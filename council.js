'use strict';

const Council = (() => {
  const roles = {
    Sceptic: ['question', 'Which assumption would change the decision?'],
    Maker: ['action', 'What can we try cheaply and undo?'],
    Operator: ['context', 'Who has to do the work if this fails?'],
    Researcher: ['question', 'What would constitute enough evidence?'],
    Advocate: ['context', 'Who lives with the consequences?'],
    Designer: ['action', 'Can we make the safer path easier?'],
    Historian: ['context', 'Which past failure is worth remembering?'],
    Auditor: ['question', 'What evidence would survive a challenge?'],
    Engineer: ['action', 'Which change would remove the failure mode?'],
    Analyst: ['question', 'What is the cost of being wrong?']
  };
  const initialPanel = Object.keys(roles).slice(0, 5);

  function validate({ question, brief, panel }) {
    if (typeof question !== 'string' || !question.trim() || question.length > 400 ||
        typeof brief !== 'string' || brief.length > 1000) {
      throw new Error('Write a question of up to 400 characters and a brief of up to 1,000.');
    }
    if (!Array.isArray(panel) || panel.length !== 5 || new Set(panel).size !== 5 ||
        panel.some(role => typeof role !== 'string' || !Object.hasOwn(roles, role)) ||
        new Set(panel.map(role => roles[role][0])).size !== 3) {
      throw new Error('Choose five different members. Include a questioner, a doer and someone who sees the wider picture.');
    }
  }

  async function convene({ question, brief, panel }, ask, { timeout = 30000 } = {}) {
    validate({ question, brief, panel });
    let attempts = 0;
    async function collect(call, fields) {
      attempts++;
      const controller = new AbortController();
      let timer;
      try {
        const expired = new Promise(resolve => {
          timer = setTimeout(() => {
            controller.abort();
            resolve(null);
          }, timeout);
        });
        const data = await Promise.race([ask(call, controller.signal), expired]);
        const clean = {};
        for (const field of fields) {
          const value = data?.[field];
          if (typeof value !== 'string' || !value.trim() || value.length > 1600) return null;
          clean[field] = value.trim();
        }
        return clean;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    const members = await Promise.all(panel.map(async (role, seat) => {
      const answer = await collect({ round: 'answer', seat, role, question, brief }, ['text']);
      return { role, answer: answer?.text ?? null, critique: null };
    }));
    const answers = members.map(m => m.answer);
    if (answers.filter(Boolean).length < 2) {
      return { question, brief, members, verdict: null, state: 'failed', attempts };
    }
    await Promise.all(members.map(async (member, seat) => {
      if (!member.answer) return;
      member.critique = await collect({
        round: 'critique', seat, role: member.role, question, brief,
        answers: answers.filter((text, index) => text && index !== seat)
      }, ['strongest', 'weakest']);
    }));
    const verdict = await collect({
      round: 'chair', seat: 5, question, brief, answers: answers.filter(Boolean),
      critiques: members.map(m => m.critique).filter(Boolean)
    }, ['agreement', 'split', 'decision']);
    const state = !verdict ? 'failed' : members.every(m => m.critique) ? 'complete' : 'partial';
    return { question, brief, members, verdict, state, attempts };
  }

  function validateLive(input) {
    validate(input);
    if (/\S+@\S+|(?:\d[\s().+-]*){7,}|(?:sk-|bearer\s+)[\w-]{8,}/i.test(input.question + '\n' + input.brief)) {
      throw new Error('Remove contact details, long numbers and keys before sending.');
    }
  }

  return { roles, initialPanel, convene, validate, validateLive };
})();

if (typeof module !== 'undefined') module.exports = Council;

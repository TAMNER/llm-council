'use strict';

// Both examples and all arguments are written by hand. No text leaves this page.
const Examples = (({ convene }) => {
  const cases = {
    imports: {
      title: 'A risky release',
      question: 'Should we ship the new importer on Friday?',
      brief: 'A timed-out upload created two orders when someone retried. Our first customer wants the importer for a Monday launch.',
      evidence: 'A replay test now produces one order, even after a timeout.',
      argument: {
        Sceptic: [
          'Hold it. An error message tells us what the browser saw. It says nothing about whether we created the order.',
          'Try a pilot, but test two tabs sending the same file at once. A replay in sequence misses that race.'
        ],
        Maker: [
          'Try a pilot in preview mode. Let the customer check the rows on Friday and leave the final import to a person.',
          'Try a pilot with one customer and one file. Stop at the first mismatch and count orders before anyone tries again.'
        ],
        Operator: [
          'Hold it. The team that can repair duplicate orders is away over the weekend. Put someone on duty before the first upload.',
          'Try a pilot while someone can compare the order count with the file. Put a name against the weekend handover.'
        ],
        Researcher: [
          'Hold it. Cut the connection after the write, send the same file again and count the orders. One is the only passing result.',
          'Try a pilot. The replay test covers the incident. Now repeat it with a large file and a long delay between attempts.'
        ],
        Advocate: [
          'Try a pilot using a copy of the file. The customer needs time to find bad rows before Monday, even if we import them by hand.',
          'Try a pilot. Give the customer an import receipt, a contact and a time by which we will confirm the order count.'
        ],
        Designer: [
          'Try a read-only pilot. Show the file, row count and expected changes before anyone can save them.',
          'Try a pilot. Let people look up a previous upload by file name before they reach the retry button.'
        ],
        Historian: [
          'Hold it. Last time we mistook a slow reply for a failed write. Check for a receipt first.',
          'Hold it until Monday. We proved one retry path, but a weekend launch still leaves the customer waiting for help.'
        ],
        Auditor: [
          'Hold it. We need a record of which upload created which order before we can untangle duplicates.',
          'Try a pilot if each upload has a receipt. Pick one row and trace it through to the resulting order.'
        ],
        Engineer: [
          'Hold it. Give every import a stable identifier and reuse it on retry. Enforce uniqueness where the orders are stored.',
          'Try a pilot. Check that the server remembers the identifier after a restart and keep a switch to disable writes.'
        ],
        Analyst: [
          'Hold it. Measure repair time for a duplicate order and compare it with the time saved by one import.',
          'Try a pilot and record time spent on support. A successful upload can still cost more than entering the rows by hand.'
        ]
      },
      go: 'Run a one-customer pilot. Compare the order count with the file before opening access to anyone else.',
      stop: 'Hold the live release. Offer a preview on Friday and prove that retrying a timed-out file creates only one order.',
      agreement: 'A customer needs a way to tell what happened to a file after a timeout.',
      split: 'Checking the rows early helps the customer. Turning on writes before the weekend puts the repair work on a thinly staffed team.'
    },
    invoices: {
      title: 'A matching problem',
      question: 'Can we clear matched invoices automatically?',
      brief: 'A team checks 300 invoices each morning. The new rule matches on amount and date. Two suppliers can bill the same amount on the same day.',
      evidence: 'The rule now checks supplier and invoice number too. A month of shadow runs found no false matches.',
      argument: {
        Sceptic: [
          'Hold it. Two invoices for the same amount can belong to different suppliers. The rule cannot tell them apart.',
          'Hold it. A clean month might miss quarter-end credits. Test a reversal against the original invoice.'
        ],
        Maker: [
          'Try the rule in a review queue. Prefill the likely match and let the team confirm it with one click.',
          'Try a pilot with one supplier. Route missing invoice numbers straight to the queue.'
        ],
        Operator: [
          'Hold it. A wrong match disappears from the queue. Keep an exception report that someone can check before close.',
          'Try a pilot with a daily check. Compare cleared items with the supplier statement at close.'
        ],
        Researcher: [
          'Hold it. Test two suppliers with identical dates and amounts. Count wrong matches separately from missed matches.',
          'Try a pilot. Compare a sample of cleared invoices with a manual decision every morning for the first week.'
        ],
        Advocate: [
          'Try a preview for the morning team. Highlight clashes and leave the final sign-off with the person who handles supplier calls.',
          'Try a pilot. Give the team a way to reopen a match while a supplier is on the phone.'
        ],
        Designer: [
          'Try suggested matches only. Put both candidate invoices side by side and highlight the supplier names.',
          'Try a pilot. Keep a visible record of why each invoice cleared and an obvious way to reverse it.'
        ],
        Historian: [
          'Hold it. Recurring charges often arrive in identical pairs. Find examples from the last quarter and replay them.',
          'Hold it until a quarter end has passed. A quiet month tells us little about the busiest day.'
        ],
        Auditor: [
          'Hold it. From a cleared line, I need to find the invoice, the supplier and the rule that selected them.',
          'Try a pilot. Save the matching fields with the rule version so a reviewer can reconstruct each decision.'
        ],
        Engineer: [
          'Hold it. Make ambiguous matches impossible to clear. Send zero, two or more candidates to a person.',
          'Try a pilot. Require exactly one candidate and check that running the batch twice cannot clear an invoice twice.'
        ],
        Analyst: [
          'Hold it. Count minutes saved on easy cases against hours spent finding one wrong match.',
          'Try a pilot. Track time to close and the number of reopened items, including corrections outside the morning shift.'
        ]
      },
      go: 'Pilot automatic clearing for one supplier. Keep ambiguous cases in the queue and check the first week against manual decisions.',
      stop: 'Hold automatic clearing. Show suggestions to the team and look for collisions before changing the ledger.',
      agreement: 'A plausible match can hide a mistake from the person who would normally catch it.',
      split: 'Some favour checking every suggestion. Others would sample cleared items and spend the time saved on exceptions.'
    }
  };

  function review({ role, answers, seat }) {
    const concerns = {
      Sceptic: 'What result would make us change our minds?',
      Maker: 'Which part can we test today without committing a change?',
      Operator: 'Who picks up an exception ten minutes before close?',
      Researcher: 'A passing example does not tell us how often we miss a failure.',
      Advocate: 'Who tells the affected person when we spot a mistake?',
      Designer: 'How will someone know which step is safe to repeat?',
      Historian: 'The sample may leave out the busiest day of the year.',
      Auditor: 'What record will a reviewer still be able to inspect next month?',
      Engineer: 'What happens if two people act at the same time?',
      Analyst: 'How much work does it take to undo one wrong decision?'
    };
    const argument = answers[seat % answers.length];
    const example = argument.slice(argument.indexOf('. ') + 2).split('. ')[0];
    return { strongest: '“' + example + '”', weakest: concerns[role] };
  }

  function rehearse(id, changed, panel, fault = '', delay = 0) {
    const item = cases[id];
    const brief = changed ? item.brief + ' ' + item.evidence : item.brief;
    const ask = async call => {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if ((fault === 'member' && call.seat === 2) || (fault === 'chair' && call.round === 'chair')) {
        throw new Error('Simulated timeout');
      }
      if (call.round === 'answer') return { text: item.argument[call.role][Number(changed)] };
      if (call.round === 'critique') return review(call);
      const support = call.answers.filter(text => text.startsWith('Try')).length;
      return {
        agreement: item.agreement, split: item.split,
        decision: changed && support > call.answers.length / 2 ? item.go : item.stop
      };
    };
    return convene({ question: item.question, brief, panel }, ask);
  }

  return { cases, rehearse };
})(typeof module !== 'undefined' ? require('./council.js') : Council);

if (typeof module !== 'undefined') module.exports = Examples;

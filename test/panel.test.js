const test = require('node:test');
const assert = require('node:assert/strict');
const { convene, initialPanel } = require('../council.js');

const question = 'Should we release this change today?';
const brief = 'The release window closes at noon.';
const request = { question, brief, panel: initialPanel };

test('all five members can start without seeing any other reply', async () => {
  const pending = [];
  const first = [];
  const run = convene(request, async (call) => {
    if (call.round === 'answer') {
      first.push(call);
      return new Promise(resolve => pending.push(resolve));
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.length, 5);
  assert.equal(new Set(first.map(c => c.role)).size, 5);
  for (const call of first) {
    assert.equal(call.question, question);
    assert.equal(call.brief, brief);
    assert.equal(call.answers, undefined);
  }
  pending.reverse().forEach((resolve, index) => resolve({ text: 'Option ' + index }));
  const result = await run;
  assert.equal(result.members[0].answer, 'Option 4');
  assert.deepEqual(result.members.map(m => m.role), initialPanel);
});

test('each critique sees only four unnamed answers, then the chair sees all the evidence', async () => {
  const calls = [];
  const result = await convene(request, async call => {
    calls.push(call);
    if (call.round === 'answer') return { text: 'Idea ' + call.seat, model: 'private-id' };
    if (call.round === 'critique') return { strongest: 'Rollback', weakest: 'Coverage' };
    return { agreement: 'Check the risk', split: 'Timing', decision: 'Hold it.' };
  });
  const reviews = calls.filter(c => c.round === 'critique');
  assert.equal(reviews.length, 5);
  for (const review of reviews) {
    assert.deepEqual(review.answers.slice().sort(),
      ['Idea 0', 'Idea 1', 'Idea 2', 'Idea 3', 'Idea 4'].filter(s => s !== 'Idea ' + review.seat));
  }
  const chair = calls.at(-1);
  assert.equal(chair.round, 'chair');
  assert.equal(chair.answers.length, 5);
  assert.equal(chair.critiques.length, 5);
  assert.equal(chair.critiques[0].strongest, 'Rollback');
  assert.equal(result.members[4].critique.weakest, 'Coverage');
  assert.equal(result.verdict.decision, 'Hold it.');
  assert.equal(result.state, 'complete');
});

test('one missing answer and one invalid review leave an explicitly partial verdict', async () => {
  const seen = [];
  const result = await convene(request, async call => {
    seen.push(call);
    if (call.round === 'answer' && call.seat === 2) throw new Error('internal details');
    if (call.round === 'answer') return { text: 'Evidence ' + call.seat };
    if (call.round === 'critique' && call.seat === 1) return { strongest: 'Only half' };
    if (call.round === 'critique') return { strongest: 'Cheap', weakest: 'Risk' };
    return { agreement: 'Small step', split: 'Timing', decision: 'Pilot' };
  });
  assert.equal(result.state, 'partial');
  assert.equal(result.members[2].answer, null);
  assert.equal(result.members[1].critique, null);
  assert.equal(result.verdict.decision, 'Pilot');
  assert.equal(result.attempts, 10);
  assert.equal(seen.at(-1).critiques.length, 3);
  assert.equal(seen.at(-1).answers.length, 4);
  assert.equal(JSON.stringify(result).includes('internal details'), false);
});

test('a silent panel times out once and cannot produce a verdict', async () => {
  const result = await convene(request, () => new Promise(() => {}), { timeout: 20 });
  assert.equal(result.state, 'failed');
  assert.equal(result.verdict, null);
  assert.equal(result.attempts, 5);
  assert.ok(result.members.every(m => !m.answer));
});

test('an unbalanced or malformed brief never starts a call', async () => {
  let started = 0;
  for (const bad of [
    { question: ' ' }, { question: 'q'.repeat(401) }, { brief: 'x'.repeat(1001) },
    { panel: ['Maker', 'Maker', 'Maker', 'Maker', 'Maker'] },
    { panel: ['Maker', 'Operator', 'Advocate', 'Designer', 'Historian'] },
    { panel: ['Sceptic', 'Maker', 'Operator', 'Unknown', 'Designer'] }
  ]) {
    await assert.rejects(convene({ ...request, ...bad }, () => { started++; }));
  }
  assert.equal(started, 0);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { initialPanel } = require('../council.js');
const { rehearse } = require('../examples.js');

test('replaying the same decision with new evidence changes the recommendation', async () => {
  const original = await rehearse('imports', false, initialPanel);
  const updated = await rehearse('imports', true, initialPanel);
  assert.equal(original.question, updated.question);
  assert.notEqual(original.brief, updated.brief);
  assert.match(original.verdict.decision, /Hold/);
  assert.match(updated.verdict.decision, /pilot/i);
  assert.equal(original.attempts, 11);
  assert.equal(new Set(original.members.map(m => m.answer)).size, 5);
  assert.ok(original.members.every(m => m.critique?.strongest && m.critique.weakest));
});

test('a different panel and brief yield five distinct critiques of other arguments', async () => {
  const panel = ['Engineer', 'Designer', 'Historian', 'Auditor', 'Analyst'];
  for (const id of ['imports', 'invoices']) {
    for (const choice of [false, true]) {
      const result = await rehearse(id, choice, panel);
      assert.equal(result.state, 'complete');
      assert.equal(new Set(result.members.map(m => m.critique.weakest)).size, 5);
      for (const member of result.members) {
        const quote = member.critique.strongest.split('“')[1].split('”')[0];
        assert.ok(result.members.some(m => m !== member && m.answer.includes(quote)));
      }
    }
  }
});

test('a timeout is visible and retrying keeps the original result intact', async () => {
  const partial = await rehearse('imports', false, initialPanel, 'member');
  assert.equal(partial.state, 'partial');
  assert.equal(partial.attempts, 10);
  assert.equal(partial.members.filter(m => m.answer).length, 4);
  const stopped = await rehearse('imports', false, initialPanel, 'chair');
  assert.equal(stopped.state, 'failed');
  assert.ok(stopped.members.every(m => m.critique));
  assert.equal(stopped.verdict, null);
  assert.equal((await rehearse('imports', false, initialPanel)).state, 'complete');
  assert.equal(partial.state, 'partial');
});

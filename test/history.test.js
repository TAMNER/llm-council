const test = require('node:test');
const assert = require('node:assert/strict');
const { createJournal } = require('../history.js');
const { initialPanel } = require('../council.js');
const { rehearse } = require('../examples.js');

function testStorage() {
  let value;
  return {
    getItem: () => value,
    setItem: (_, next) => { value = next; },
    removeItem: () => { value = null; }
  };
}

test('a partial result, its votes and its brief survive reopening, then deletion', async () => {
  const storage = testStorage();
  const journal = createJournal(storage);
  const result = await rehearse('imports', true, initialPanel, 'member');
  const entry = journal.add(result, { id: 'imports', changed: true });
  journal.rate(entry.id, 3, 1);
  const reopened = createJournal(storage);
  assert.equal(reopened.list()[0].result.state, 'partial');
  assert.equal(reopened.list()[0].ratings[3], 1);
  assert.equal(reopened.list()[0].result.brief, result.brief);
  reopened.remove(entry.id);
  assert.deepEqual(createJournal(storage).list(), []);
});

test('unavailable or corrupt storage never prevents another session', async () => {
  const result = await rehearse('invoices', true, initialPanel);
  const broken = testStorage();
  broken.setItem('', '[{"result":{}}]');
  for (const storage of [broken, null, { getItem() {}, setItem() { throw Error(); } }]) {
    const journal = createJournal(storage);
    assert.deepEqual(journal.list(), []);
    for (let i = 0; i < 21; i++) journal.add(result, { id: 'invoices' });
    assert.equal(journal.list().length, 20);
    assert.equal(journal.persistent(), storage === broken);
  }
});

'use strict';

function createJournal(storage) {
  const key = 'council.history.v1';
  let entries = [];
  let persistent = Boolean(storage);
  try {
    const raw = JSON.parse(storage?.getItem(key) || '[]');
    if (Array.isArray(raw)) {
      entries = raw.filter(e => typeof e?.id === 'string' && e.setup && e.ratings &&
        Number.isFinite(Date.parse(e.date)) &&
        typeof e.result?.question === 'string' && typeof e.result.brief === 'string' &&
        Array.isArray(e.result.members) && e.result.members.length === 5 &&
        e.result.members.every(member => typeof member?.role === 'string')).slice(0, 20);
    }
  } catch {
    persistent = false;
  }

  function save() {
    try {
      if (entries.length) storage.setItem(key, JSON.stringify(entries));
      else storage.removeItem(key);
      persistent = true;
    } catch {
      persistent = false;
    }
  }

  return {
    persistent: () => persistent,
    list: () => entries.slice(),
    add(result, setup) {
      const entry = { id: crypto.randomUUID(), date: new Date().toISOString(), result, setup, ratings: {} };
      entries.unshift(entry);
      entries.splice(20);
      save();
      return entry;
    },
    rate(id, index, value) {
      const entry = entries.find(item => item.id === id);
      if (entry) {
        entry.ratings[index] = value;
        save();
      }
    },
    remove(id) {
      const index = entries.findIndex(item => item.id === id);
      if (index !== -1) entries.splice(index, 1);
      save();
    }
  };
}

if (typeof module !== 'undefined') module.exports = { createJournal };

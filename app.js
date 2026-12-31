'use strict';

const byId = id => document.getElementById(id);
const selects = [];
const journal = createJournal((() => {
  try { return window.localStorage; } catch { return null; }
})());
const dialog = document.querySelector('dialog');
let currentCase = 'imports';
let live = false;
let models = [];
let pending = null;
let running = false;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, style = 'light') {
  const node = el('button', label, style);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function show(view) {
  for (const id of ['start', 'report', 'archive']) byId(id).hidden = id !== view;
  document.documentElement.dataset.mode = view === 'start' ? 'loud' : 'quiet';
  byId('notice').hidden = true;
  byId('history').textContent = view === 'archive' ? 'Back' : 'History (' + journal.list().length + ')';
  byId('storage').textContent = journal.persistent()
    ? 'The last 20 decisions stay in this browser. Remove them in History.'
    : 'Storage is unavailable. History will last only until you close or reload this page.';
  window.scrollTo(0, 0);
}

function portrait(role) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.setAttribute('class', 'portrait');
  svg.setAttribute('aria-hidden', 'true');
  const index = Object.keys(Council.roles).indexOf(role);
  const hairstyles = [
    'M15 35Q8 5 36 10L65 4L55 16L68 15L62 32L44 21L34 30L24 23Z',
    'M15 38Q4 34 12 23Q8 10 23 12Q30 0 40 9Q57 0 59 14Q76 16 64 37L58 26L42 29L29 23Z',
    'M14 30Q12 4 42 6Q68 5 66 35L56 27L48 13L47 26L24 28L21 41Z',
    'M15 52L11 30Q10 7 39 7Q68 5 68 35L64 60L56 59L57 31Q45 30 41 14Q34 31 21 31L24 59Z',
    'M14 32Q9 9 31 9Q44 1 57 13Q72 16 63 39L58 24Q38 32 24 20Z',
    'M14 39V16L25 18L20 8L43 14L47 5L67 23L61 35L54 21L28 29L23 25Z',
    'M12 38L13 23Q23 2 44 9L57 5L52 15L67 11L62 30L50 24L21 28L20 43Z',
    'M12 40Q3 23 16 18Q20 0 40 10Q61 2 64 22Q74 26 64 44L59 24L42 21L36 29L20 25Z',
    'M15 40Q12 10 25 11L56 9Q69 11 65 36L59 26L47 19L31 27L22 24Z',
    'M13 35Q5 3 36 8L45 13L63 9L67 29L60 36L55 21Q38 26 27 19L18 36Z'
  ];
  const draw = (d, fill = 'none', width = 3) => {
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', '#181724');
    path.setAttribute('fill', fill);
    path.setAttribute('stroke-width', width);
    svg.append(path);
  };
  draw('M8 77Q11 61 40 61Q67 61 72 77Z', '#F2A60C');
  draw('M17 32Q17 11 39 11Q63 11 63 32L59 50Q51 66 40 66Q26 66 20 51Z', '#FBF1E7');
  draw(hairstyles[index] || hairstyles[0], '#181724', 2);
  if ([0, 3, 7, 9].includes(index)) draw('M20 34H36V45H21ZM36 37H43M43 34H59L58 45H43Z', 'none', 2);
  draw('M29 36V41M50 36V41', 'none', 4);
  draw('M40 38L37 46H42', 'none', 2);
  draw(index % 3 === 0 ? 'M33 54L47 52' : 'M32 52Q40 59 48 52', 'none', 2);
  return svg;
}

function renderTable() {
  const panel = selects.map(select => select.value);
  byId('table').replaceChildren(...panel.map(role => {
    const item = el('figure');
    item.append(portrait(role), el('figcaption', role));
    return item;
  }));
  document.querySelector('.roster').textContent = panel.join(' · ');
  byId('problem').hidden = true;
}

function choose(id, changed = false) {
  currentCase = id;
  const item = Examples.cases[id];
  byId('question').textContent = item.question;
  byId('context').textContent = item.brief;
  byId('fact').textContent = 'Add evidence. ' + item.evidence;
  byId('evidence').checked = changed;
  for (const option of document.querySelectorAll('[data-case]')) {
    option.setAttribute('aria-pressed', String(option.dataset.case === id));
  }
}

function mode(enabled) {
  live = Boolean(enabled && models.length);
  byId('mode').textContent = live ? 'Live models' : 'Offline demo';
  byId('explain').textContent = live ? 'You review the brief before sending.' : 'Written examples. No model calls.';
  byId('examples').hidden = byId('faults').hidden = live;
  byId('custom').hidden = !live;
  byId('run').textContent = live ? 'Review brief' : 'Run council';
  byId('switch').textContent = live ? 'Use examples' : 'Use live models';
  byId('options').querySelector('summary').textContent = live ? 'Change the panel' : 'Change the panel or try a failure';
  byId('problem').hidden = true;
}

function setup(entry, changeEvidence = false) {
  const previous = entry?.setup;
  mode(previous?.live);
  if (live) {
    byId('ask').value = entry.result.question;
    byId('background').value = entry.result.brief;
  } else {
    const id = previous?.id === 'invoices' ? 'invoices' : 'imports';
    choose(id, changeEvidence || Boolean(previous?.changed));
  }
  selects.forEach((select, i) => {
    select.value = entry?.result.members[i]?.role || Council.initialPanel[i];
  });
  byId('fault').value = '';
  byId('options').open = false;
  renderTable();
  show('start');
}

function labelled(title, text) {
  const p = el('p');
  p.append(el('strong', title), document.createTextNode(text));
  return p;
}

function download(entry) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(entry, null, 2)], { type: 'application/json' }));
  const link = el('a');
  link.href = url;
  link.download = 'council-' + entry.date.slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function speaker(entry, member, index) {
  const section = el('details');
  const summary = el('summary');
  summary.append(portrait(member.role), el('span', member.role));
  if (!member.answer || !member.critique) {
    summary.append(el('span', member.answer ? 'No critique' : 'No answer', 'tag tag--blocked'));
  }
  const body = el('div', '', 'copy');
  body.append(el('p', member.answer || 'This member did not return an answer.'));
  if (member.critique) {
    body.append(labelled('Strongest point', member.critique.strongest),
      labelled('Weakest point', member.critique.weakest));
  }
  if (member.answer) {
    const actions = el('div', '', 'actions');
    const vote = value => {
      const next = entry.ratings[index] === value ? 0 : value;
      journal.rate(entry.id, index, next);
      update();
    };
    const yes = button('Useful', () => vote(1));
    const no = button('Missed the point', () => vote(-1));
    function update() {
      yes.setAttribute('aria-pressed', String(entry.ratings[index] === 1));
      no.setAttribute('aria-pressed', String(entry.ratings[index] === -1));
    }
    update();
    actions.append(yes, no);
    body.append(actions);
  }
  section.append(summary, body);
  return section;
}

function report(entry) {
  const { result, setup: options } = entry;
  const { members, verdict, question, state } = result;
  const panel = el('div', '', 'rows');
  members.forEach((member, index) => panel.append(speaker(entry, member, index)));
  const meta = options.live ? result.attempts + ' live requests' : 'Offline example';
  const tally = members.filter(m => m.answer).length + ' replies · ' +
    members.filter(m => m.critique).length + ' critiques';
  const card = el('section', '', 'card card--lifted');
  card.append(el('strong', [meta, tally, state].join(' · '), 'meta'));
  if (verdict) {
    const decision = el('h2', verdict.decision);
    decision.dataset.testid = 'decision';
    card.append(decision, labelled('Where they agree. ', verdict.agreement), labelled('Where they differ. ', verdict.split));
  } else {
    card.append(el('h2', 'No verdict'), el('p', members.filter(m => m.answer).length < 2
      ? 'Fewer than two members replied. The council stopped before critique.'
      : 'The chair did not return a usable verdict. The individual answers are below.'));
    if (options.live) card.append(el('p', 'Check your key, model access and JSON support. Another run may incur charges.'));
  }
  const actions = el('div', '', 'actions');
  if (state !== 'complete') {
    actions.append(button('Review and retry', () => setup(entry), ''));
  } else if (!options.live && !options.changed) {
    actions.append(button('New evidence', () => setup(entry, true), ''));
  } else if (options.live && models.length) {
    actions.append(button('Edit brief', () => setup(entry), ''));
  }
  actions.append(button('New council', () => setup(), 'btn--secondary'));
  card.append(actions);
  const description = el('details');
  description.append(el('summary', 'Read the brief'), el('p', result.brief || 'No extra context.'));
  if (options.live && Array.isArray(options.models)) description.append(el('p', options.models.join(', ')));
  const destination = byId('report');
  destination.replaceChildren(el('h3', question), card, description, el('h3', 'Answers and critiques'),
    el('p', 'Open a response to see how that member judged the other replies.'), panel,
    button('Download this decision', () => download(entry)));
  if (!journal.persistent()) destination.append(el('p', 'Storage unavailable. Download this decision before you leave.'));
  show('report');
  destination.querySelector('h2').tabIndex = -1;
  destination.querySelector('h2').focus({ preventScroll: true });
}

function archive() {
  const records = byId('records');
  records.replaceChildren();
  for (const entry of journal.list()) {
    const item = el('li');
    const open = button(entry.result.question, () => report(entry));
    const meta = [new Date(entry.date).toLocaleString('en-GB'),
      entry.setup.live ? 'Live' : 'Offline', entry.result.state];
    open.append(el('span', meta.join(' · ')));
    const remove = button('Delete', () => {
      if (remove.textContent === 'Confirm') {
        journal.remove(entry.id);
        archive();
      } else {
        remove.textContent = 'Confirm';
      }
    }, 'link');
    item.append(open, remove);
    records.append(item);
  }
  byId('empty').hidden = Boolean(records.children.length);
  records.hidden = !records.children.length;
  show('archive');
}

function problem(message) {
  byId('problem').textContent = message;
  byId('problem').hidden = false;
}

async function run({ input, options, review }) {
  if (running) return;
  running = true;
  byId('start').inert = byId('history').disabled = true;
  byId('notice').textContent = options.live ? 'Waiting for the panel. This can take up to 90 seconds.' :
    'Running the written example…';
  byId('notice').hidden = false;
  byId('run').textContent = 'Running…';
  try {
    let result;
    if (options.live) {
      const response = await fetch('/api/decision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, confirmed: true, approvedModels: options.models, review }),
        signal: AbortSignal.timeout(100000)
      });
      if (!response.ok) {
        problem(response.status === 412 ? 'The review changed or expired. Review the details again.' :
          response.status === 409 ? 'Another council is running. Wait for it to finish.' :
          'The server declined this brief. Check your local setup and review the details.');
        return;
      }
      result = await response.json();
    } else {
      result = await Examples.rehearse(options.id, options.changed, input.panel, options.fault, 160);
    }
    report(journal.add(result, options));
  } catch {
    problem(options.live ? 'Lost contact with the local server. Requests may have run. Check usage before trying again.' :
      'This example could not finish. Reload the page to start again.');
  } finally {
    byId('start').inert = byId('history').disabled = false;
    byId('notice').hidden = true;
    byId('run').textContent = live ? 'Review brief' : 'Run council';
    running = false;
  }
}

byId('brief').addEventListener('submit', async event => {
  event.preventDefault();
  if (running) return;
  const item = Examples.cases[currentCase];
  const input = {
    question: live ? byId('ask').value.trim() : item.question,
    brief: live ? byId('background').value.trim() : item.brief,
    panel: selects.map(select => select.value)
  };
  try {
    if (live) Council.validateLive(input);
    else Council.validate(input);
  } catch (error) {
    problem(error.message);
    return;
  }
  byId('problem').hidden = true;
  if (live) {
    running = true;
    byId('start').inert = byId('history').disabled = true;
    try {
      const response = await fetch('/api/review', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, approvedModels: models }),
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) {
        problem(response.status === 412 ? 'The models changed. Reload and review the panel again.' :
          'The local server declined the brief. Check your details and settings.');
        return;
      }
      const { review } = await response.json();
      pending = { input, options: { live, models }, review };
    } catch {
      problem('Could not prepare a review. Check the local server. No provider requests were made.');
      return;
    } finally {
      running = false;
      byId('start').inert = byId('history').disabled = false;
    }
    byId('preview').textContent = [input.question, input.brief, input.panel.join(', ')].join('\n\n');
    byId('models').textContent = models.length === 1 ? 'All seats use ' + models[0] :
      [...input.panel, 'Chair'].map((name, i) => name + ' uses ' + models[i]).join('. ');
    dialog.returnValue = '';
    dialog.showModal();
  } else {
    run({ input, options: { live, id: currentCase, changed: byId('evidence').checked, fault: byId('fault').value } });
  }
});

dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'send' && pending) run(pending);
  pending = null;
});

byId('table').after(el('p', '', 'roster'));
for (let i = 0; i < 5; i++) {
  const select = el('select');
  const label = el('label');
  for (const [name, [type]] of Object.entries(Council.roles)) {
    const typeName = { question: 'questioner', action: 'doer', context: 'wider view' }[type];
    select.add(new Option(name + ' · ' + typeName, name));
  }
  select.addEventListener('change', renderTable);
  label.append('Seat ' + (i + 1), select);
  selects.push(select);
  byId('seats').append(label);
}
for (const option of document.querySelectorAll('[data-case]')) {
  option.addEventListener('click', () => choose(option.dataset.case));
}
byId('switch').onclick = () => mode(!live);
byId('new').onclick = () => setup();
let previous = 'start';
byId('history').onclick = () => {
  if (!byId('archive').hidden) show(previous);
  else {
    previous = byId('report').hidden ? 'start' : 'report';
    archive();
  }
};

setup();
if (location.origin === 'http://127.0.0.1:8181') {
  fetch('/api/config').then(r => r.json()).then(data => {
    models = data.models;
    byId('switch').hidden = !models.length;
  }).catch(() => {});
}

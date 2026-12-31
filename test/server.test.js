const test = require('node:test');
const assert = require('node:assert/strict');
const { initialPanel } = require('../council.js');
const { createApp } = require('../server.js');

const origin = 'http://127.0.0.1:8181';
const env = { OPENROUTER_API_KEY: 'test-key', COUNCIL_MODELS: 'test/model' };
const proposal = { panel: initialPanel, question: 'When should we launch?', brief: 'Staging passed.' };
function submit(changes = {}, source = origin) {
  return new Request(origin + '/api/decision', {
    method: 'POST', headers: { origin: source, 'content-type': 'application/json' },
    body: JSON.stringify({ ...proposal, confirmed: true, approvedModels: ['test/model'], ...changes })
  });
}

async function prepare(app, changes = {}) {
  const response = await app(new Request(origin + '/api/review', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ ...proposal, approvedModels: ['test/model'], ...changes })
  }));
  assert.equal(response.status, 200);
  return (await response.json()).review;
}

test('disabled, unconfirmed, cross-origin and sensitive requests spend nothing', async () => {
  let calls = 0;
  const spy = () => { calls++; };
  const disabled = createApp({}, spy);
  assert.equal((await disabled(submit())).status, 503);
  const app = createApp(env, spy);
  assert.equal((await app(submit({ confirmed: false }))).status, 400);
  assert.equal((await app(submit({}, 'https://external.invalid'))).status, 403);
  for (const brief of ['Contact a@example.org', 'Phone +44 7700 900 123', 'Account 12003456']) {
    assert.equal((await app(submit({ brief }))).status, 400);
  }
  assert.equal(calls, 0);
});

test('six configured models share only the evidence needed for each round', async () => {
  const requests = [];
  const models = Array.from({ length: 6 }, (_, i) => 'example/model-' + i);
  const app = createApp({ ...env, COUNCIL_MODELS: models.join(',') }, async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url, headers: init.headers, body });
    const input = JSON.parse(body.messages[1].content);
    const reply = input.critiques
      ? { agreement: 'Ready', split: 'Scope', decision: 'Pilot' }
      : input.answers ? { strongest: 'Evidence', weakest: 'Timing' }
        : { text: 'Idea ' + body.model.at(-1) };
    return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
  });
  const config = await (await app(new Request(origin + '/api/config'))).json();
  assert.deepEqual(config.models, models);
  assert.equal(JSON.stringify(config).includes(env.OPENROUTER_API_KEY), false);
  const review = await prepare(app, { approvedModels: models });
  const response = await app(submit({ approvedModels: models, review }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.state, 'complete');
  assert.equal(result.verdict.decision, 'Pilot');
  assert.equal(requests.length, 11);
  for (const [i, request] of requests.entries()) {
    assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(request.headers.Authorization, 'Bearer test-key');
    assert.equal(request.body.model, models[i === 10 ? 5 : i % 5]);
    const input = JSON.parse(request.body.messages[1].content);
    assert.deepEqual(Object.keys(input).sort(), i < 5 ? ['brief', 'question'] :
      i < 10 ? ['answers', 'brief', 'question'] : ['answers', 'brief', 'critiques', 'question']);
    if (i >= 5 && i < 10) {
      assert.equal(input.answers.includes('Idea ' + (i - 5)), false);
      assert.equal(input.answers.length, 4);
    }
  }
  assert.equal(JSON.stringify(result).includes(env.OPENROUTER_API_KEY), false);
});

test('a second send cannot overlap the first, and a provider error never leaks text or triggers a retry', async () => {
  let unblock;
  const gate = new Promise(resolve => { unblock = resolve; });
  let calls = 0;
  const app = createApp(env, async () => {
    calls++;
    await gate;
    return new Response('private error', { status: 429 });
  });
  const firstTicket = await prepare(app);
  const secondTicket = await prepare(app);
  const first = app(submit({ review: firstTicket }));
  await new Promise(resolve => setImmediate(resolve));
  const second = app(submit({ review: secondTicket }));
  await new Promise(resolve => setImmediate(resolve));
  unblock();
  assert.equal((await second).status, 409);
  const result = await (await first).json();
  assert.equal(result.state, 'failed');
  assert.equal(result.verdict, null);
  assert.equal(JSON.stringify(result).includes('private'), false);
  assert.equal(calls, 5);
  assert.equal((await app(submit({ review: secondTicket }))).status, 200);
});

test('the local server serves the demo and refuses private files or an oversized request', async () => {
  const app = createApp(env, () => { throw Error('unexpected provider'); });
  for (const path of ['/', '/council.js', '/fonts/sofia-sans.woff2']) {
    const resource = await app(new Request(origin + path));
    assert.equal(resource.status, 200);
    assert.ok((await resource.arrayBuffer()).byteLength > 100);
  }
  for (const path of ['/server.js', '/.env', '/test/server.test.js']) {
    assert.equal((await app(new Request(origin + path))).status, 404);
  }
  assert.equal((await app(submit({ ignored: 'x'.repeat(20000) }))).status, 413);
});

test('a changed model list requires a fresh review before any spend', async () => {
  let calls = 0;
  const app = createApp(env, () => { calls++; });
  const response = await app(submit({ approvedModels: ['test/different-model'] }));
  assert.equal(response.status, 412);
  assert.equal(calls, 0);
});

test('live review binds the exact panel and brief, expires and cannot be used twice', async () => {
  let calls = 0;
  let time = 0;
  const app = createApp(env, async () => { calls++; return new Response('', { status: 429 }); }, () => time);
  assert.equal((await app(submit())).status, 412);
  const review = await prepare(app);
  assert.equal(calls, 0);
  assert.equal((await app(submit({ review, brief: 'A new brief' }))).status, 412);
  assert.equal((await app(submit({ review, panel: initialPanel.slice().reverse() }))).status, 412);
  assert.equal(calls, 0);
  assert.equal((await app(submit({ review }))).status, 200);
  assert.equal((await app(submit({ review }))).status, 412);
  const expired = await prepare(app);
  time += 301_000;
  assert.equal((await app(submit({ review: expired }))).status, 412);
  assert.equal(calls, 5);
});

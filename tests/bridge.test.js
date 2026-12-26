'use strict';
// Real WebSocket handshake + simulator delivery against a live bridge on a
// random free port (never 8765 in tests, docs/09 section 10).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('../bridge/node_modules/ws');
const { createBridge } = require('../bridge/src/bridge');
const { createLogger } = require('../bridge/src/logger');
const { makeMessage } = require('../bridge/src/protocol');

const silent = createLogger({ level: 'error', sink: () => {} });
let bridge;
let port;

before(async () => {
  bridge = createBridge({
    port: 0, logger: silent, heartbeatMs: 200,
    simulate: true, simulateDelayMs: 10, tikfinity: false,
  });
  port = await bridge.start();
});

after(async () => { await bridge.close(); });

function connectClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const received = [];
    const waiters = [];
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString('utf8'));
      received.push(msg);
      for (let i = waiters.length - 1; i >= 0; i -= 1) {
        if (waiters[i].predicate(msg)) { waiters[i].resolve(msg); waiters.splice(i, 1); }
      }
      if (msg.event_type === 'PING') {
        ws.send(JSON.stringify(makeMessage('PONG', { in_reply_to: msg.event_id })));
      }
    });
    ws.once('open', () => resolve({
      ws,
      received,
      waitFor(predicate, timeoutMs = 5000) {
        const existing = received.find(predicate);
        if (existing) return Promise.resolve(existing);
        return new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error('waitFor timeout')), timeoutMs);
          waiters.push({ predicate, resolve: (m) => { clearTimeout(timer); res(m); } });
        });
      },
    }));
    ws.once('error', reject);
  });
}

test('handshake: HELLO -> WELCOME + MATCH_STATE snapshot, protocol 1.0', async () => {
  const client = await connectClient();
  client.ws.send(JSON.stringify(makeMessage('HELLO', { client: 'godot', client_version: '0.1.0' })));
  const welcome = await client.waitFor((m) => m.event_type === 'WELCOME');
  assert.equal(welcome.protocol_version, '1.0');
  assert.ok(welcome.payload.session_id);
  assert.equal(welcome.payload.server, 'troll-wars-bridge');
  assert.equal(welcome.payload.tikfinity_status, 'disconnected');
  const snapshot = await client.waitFor((m) => m.event_type === 'MATCH_STATE');
  assert.equal(snapshot.payload.state, 'IDLE');
  client.ws.close();
  await new Promise((r) => setTimeout(r, 50));
});

test('handshake: wrong protocol_version -> ERROR UNSUPPORTED_PROTOCOL_VERSION + close', async () => {
  const client = await connectClient();
  const bad = makeMessage('HELLO', { client: 'godot', client_version: '0.1.0' });
  bad.protocol_version = '9.9';
  client.ws.send(JSON.stringify(bad));
  const err = await client.waitFor((m) => m.event_type === 'ERROR');
  assert.equal(err.payload.code, 'UNSUPPORTED_PROTOCOL_VERSION');
  await new Promise((resolve) => client.ws.once('close', resolve));
});

test('game message before HELLO -> ERROR HANDSHAKE_REQUIRED', async () => {
  const client = await connectClient();
  client.ws.send(JSON.stringify(makeMessage('ACK', { in_reply_to: 'x', status: 'applied' })));
  const err = await client.waitFor((m) => m.event_type === 'ERROR');
  assert.equal(err.payload.code, 'HANDSHAKE_REQUIRED');
  client.ws.close();
  await new Promise((r) => setTimeout(r, 50));
});

test('simulator: JOINs, TROLL, gifts tier 1-4, LIKE_METER + COMMUNITY_CHAOS reach the client', async () => {
  // Fresh bridge so the simulator has not run yet.
  const simBridge = createBridge({
    port: 0, logger: silent, heartbeatMs: 0,
    simulate: true, simulateDelayMs: 5, tikfinity: false,
  });
  const simPort = await simBridge.start();
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${simPort}`);
    const received = [];
    ws.on('message', (d) => received.push(JSON.parse(d.toString('utf8'))));
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    ws.send(JSON.stringify(makeMessage('HELLO', { client: 'godot', client_version: '0.1.0' })));
    const deadline = Date.now() + 8000;
    const has = (fn) => received.some(fn);
    while (Date.now() < deadline) {
      const joins = received.filter((m) => m.event_type === 'PLAYER_JOIN');
      const gifts = received.filter((m) => m.event_type === 'GIFT_EFFECT');
      if (joins.length >= 6 && gifts.length >= 4 &&
          has((m) => m.event_type === 'PRANK_TRIGGER') &&
          has((m) => m.event_type === 'COUNTER_TRIGGER') &&
          has((m) => m.event_type === 'REVENGE_TRIGGER') &&
          has((m) => m.event_type === 'VOTE_CAST') &&
          has((m) => m.event_type === 'COMMUNITY_CHAOS') &&
          has((m) => m.event_type === 'LIKE_METER')) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    const joins = received.filter((m) => m.event_type === 'PLAYER_JOIN');
    assert.equal(joins.length, 6);
    assert.ok(joins.some((m) => m.payload.team === 'RED'));
    assert.ok(joins.some((m) => m.payload.team === 'BLUE'));
    const tiers = received.filter((m) => m.event_type === 'GIFT_EFFECT')
      .map((m) => m.payload.tier).sort();
    assert.deepEqual(tiers, [1, 2, 3, 4]);
    for (const gift of received.filter((m) => m.event_type === 'GIFT_EFFECT')) {
      assert.equal('score' in gift.payload, false, 'gift must never carry score');
    }
    assert.ok(has((m) => m.event_type === 'PRANK_TRIGGER'));
    assert.ok(has((m) => m.event_type === 'COUNTER_TRIGGER'));
    assert.ok(has((m) => m.event_type === 'REVENGE_TRIGGER'));
    assert.ok(has((m) => m.event_type === 'VOTE_CAST'));
    assert.ok(has((m) => m.event_type === 'LIKE_METER' && m.payload.target === 500));
    assert.ok(has((m) => m.event_type === 'COMMUNITY_CHAOS'));
    // Every message carries the 1.0 envelope with a unique event_id.
    const ids = new Set(received.map((m) => m.event_id));
    assert.equal(ids.size, received.length);
    assert.ok(received.every((m) => m.protocol_version === '1.0'));
    ws.close();
  } finally {
    await simBridge.close();
  }
});

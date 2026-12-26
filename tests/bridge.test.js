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

test('simulator: full match (14 joins, 12 pranks, counter/revenge/vote, gifts 1-4, chaos, RESULT)', async () => {
  // Fresh bridge so the simulator has not run yet. TW_SPEED-style fast match:
  // 130 match-seconds at speed 40 = 3.25s real.
  const simBridge = createBridge({
    port: 0, logger: silent, heartbeatMs: 0,
    simulate: true, speed: 40, simSpeed: 40, tikfinity: false,
  });
  const simPort = await simBridge.start();
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${simPort}`);
    const received = [];
    ws.on('message', (d) => received.push(JSON.parse(d.toString('utf8'))));
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    ws.send(JSON.stringify(makeMessage('HELLO', { client: 'godot', client_version: '0.2.0' })));
    const deadline = Date.now() + 12000;
    const has = (fn) => received.some(fn);
    while (Date.now() < deadline) {
      if (has((m) => m.event_type === 'RESULT')) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    const joins = received.filter((m) => m.event_type === 'PLAYER_JOIN');
    assert.equal(joins.length, 14);
    assert.equal(joins.filter((m) => m.payload.team === 'RED').length, 7);
    assert.equal(joins.filter((m) => m.payload.team === 'BLUE').length, 7);
    const states = received.filter((m) => m.event_type === 'MATCH_STATE')
      .map((m) => m.payload.state);
    assert.deepEqual(states.slice(0, 7),
      ['IDLE', 'CHALLENGE', 'JOIN', 'MATCH', 'REVENGE', 'FINAL_CHAOS', 'RESULT']);
    const pranks = new Set(received.filter((m) => m.event_type === 'PRANK_TRIGGER')
      .map((m) => m.payload.prank_id));
    assert.equal(pranks.size, 12, `expected all 12 pranks, got ${[...pranks]}`);
    const tiers = received.filter((m) => m.event_type === 'GIFT_EFFECT')
      .map((m) => m.payload.tier).sort();
    assert.deepEqual(tiers, [1, 2, 3, 4]);
    for (const gift of received.filter((m) => m.event_type === 'GIFT_EFFECT')) {
      assert.equal('score' in gift.payload, false, 'gift must never carry score');
    }
    assert.ok(received.filter((m) => m.event_type === 'COUNTER_TRIGGER').length >= 3);
    assert.ok(received.filter((m) => m.event_type === 'REVENGE_TRIGGER').length >= 3);
    assert.ok(received.filter((m) => m.event_type === 'VOTE_CAST').length >= 8);
    assert.ok(has((m) => m.event_type === 'LIKE_METER' && m.payload.target === 500));
    assert.ok(has((m) => m.event_type === 'COMMUNITY_CHAOS'));
    assert.ok(has((m) => m.event_type === 'SCORE_UPDATE' && m.payload.entries.length === 14));
    const result = received.find((m) => m.event_type === 'RESULT');
    assert.ok(result, 'RESULT must arrive');
    assert.ok(result.payload.winner_username);
    assert.ok(['RED', 'BLUE'].includes(result.payload.winning_team));
    assert.equal(result.payload.entries.length, 14);
    // Every message carries the 1.0 envelope with a unique event_id.
    const ids = new Set(received.map((m) => m.event_id));
    assert.equal(ids.size, received.length);
    assert.ok(received.every((m) => m.protocol_version === '1.0'));
    ws.close();
  } finally {
    await simBridge.close();
  }
});

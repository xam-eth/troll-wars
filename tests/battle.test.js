'use strict';
// Duel 5 Jalur bridge tests: registry assignment/cooldowns/caps, battle
// pipeline routing + aliases, fixture recorder sanitization, example
// replay, envelope validity, and a real-WebSocket battle simulator run.
// TikFinity payload shapes here are the UNVERIFIED community hypothesis
// (docs/10); these tests pin OUR defensive behavior, not TikFinity facts.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('../bridge/node_modules/ws');
const { BattleRegistry } = require('../bridge/src/battle');
const { Pipeline, parseCommand } = require('../bridge/src/pipeline');
const { FixtureRecorder, replayFixture, sanitizeValue, EXAMPLE_FIXTURE_PATH } = require('../bridge/src/fixture');
const { makeMessage, validateEnvelope } = require('../bridge/src/protocol');
const { MESSAGE_TYPES } = require('../bridge/src/constants');
const { createBridge } = require('../bridge/src/bridge');
const { createLogger } = require('../bridge/src/logger');
const { loadConfig } = require('../bridge/src/config');

const silent = createLogger({ level: 'error', sink: () => {} });
const u = (id, username) => ({ id, username: username || id });

function makeRegistry(config) {
  const sent = [];
  let nowMs = 1_000_000;
  const registry = new BattleRegistry({
    emit: (priority, type, payload) => { sent.push({ priority, type, payload }); return { accepted: true }; },
    logger: silent,
    config,
    now: () => nowMs,
    getTikFinityStatus: () => 'connected',
  });
  return { registry, sent, advance: (ms) => { nowMs += ms; } };
}

const ofType = (sent, type) => sent.filter((m) => m.type === type);

test('battle join: no team = fewest players, main lanes 0-4 then support', () => {
  const { registry, sent } = makeRegistry();
  for (let i = 1; i <= 10; i += 1) registry.join(u(`p${i}`));
  const joins = ofType(sent, 'BATTLE_PLAYER_JOIN').map((m) => m.payload);
  assert.equal(joins.filter((j) => j.team === 'RED' && j.slot === 'main').length, 5);
  assert.equal(joins.filter((j) => j.team === 'BLUE' && j.slot === 'main').length, 5);
  assert.deepEqual(
    joins.filter((j) => j.team === 'RED').map((j) => j.lane).sort(), [0, 1, 2, 3, 4]);
  // 11th and 12th joiners take support slots, still balanced.
  registry.join(u('p11'));
  registry.join(u('p12'));
  const support = ofType(sent, 'BATTLE_PLAYER_JOIN')
    .map((m) => m.payload).filter((j) => j.slot === 'support');
  assert.deepEqual(support.map((j) => j.team).sort(), ['BLUE', 'RED']);
  assert.ok(support.every((j) => j.lane === 0 && j.source === 'join'));
});

test('battle join: RED/BLUE preference honored, full team falls to other, then waitlist notice', () => {
  const { registry, sent } = makeRegistry();
  for (let i = 1; i <= 10; i += 1) registry.join(u(`red${i}`), { preferredTeam: 'RED' });
  // RED now has 5 main + 5 support; next RED fan lands on BLUE main.
  const overflow = registry.join(u('redfan'), { preferredTeam: 'RED' });
  assert.equal(overflow.team, 'BLUE');
  assert.equal(overflow.slot, 'main');
  for (let i = 1; i <= 9; i += 1) registry.join(u(`blue${i}`), { preferredTeam: 'BLUE' });
  // Arena full (20): next joiner is waitlisted with a SYSTEM_NOTICE.
  assert.equal(registry.join(u('late'), { preferredTeam: 'RED' }), null);
  const notice = ofType(sent, 'SYSTEM_NOTICE').at(-1);
  assert.equal(notice.priority, 'SYSTEM');
  assert.equal(notice.payload.notice, 'battle_waitlist');
  assert.equal(notice.payload.user_id, 'late');
  assert.equal(notice.payload.waitlist_position, 1);
  assert.equal(registry.players.size, 20);
});

test('battle join: same user rejoining is idempotent and re-emits the same slot', () => {
  const { registry, sent } = makeRegistry();
  const first = registry.join(u('p1', 'Satu'), { preferredTeam: 'BLUE' });
  const again = registry.join(u('p1', 'SatuBaru'), { preferredTeam: 'RED' });
  assert.equal(again.team, 'BLUE');
  assert.equal(again.lane, first.lane);
  assert.equal(registry.players.size, 1);
  const joins = ofType(sent, 'BATTLE_PLAYER_JOIN');
  assert.equal(joins.length, 2);
  assert.equal(joins[1].payload.username, 'SatuBaru');
  assert.equal(joins[1].payload.team, 'BLUE');
});

test('battle follow: support slot preference, full support = notice, never main', () => {
  const { registry, sent } = makeRegistry();
  const follower = registry.join(u('fan1'), { source: 'follow' });
  assert.equal(follower.slot, 'support');
  assert.equal(follower.source, 'follow');
  // Fill every remaining support slot (9 more), main rows stay empty.
  for (let i = 2; i <= 10; i += 1) registry.join(u(`fan${i}`), { source: 'follow' });
  assert.equal(registry.teamCounts('RED').main, 0);
  assert.equal(registry.teamCounts('BLUE').main, 0);
  assert.equal(registry.join(u('fan11'), { source: 'follow' }), null);
  const notice = ofType(sent, 'SYSTEM_NOTICE').at(-1);
  assert.equal(notice.payload.notice, 'battle_follow_full');
  // A normal JOIN still gets a main slot afterwards.
  assert.equal(registry.join(u('fighter')).slot, 'main');
});

test('battle command: SERANG/TAHAN cooldowns per player (2s/5s), alias accepted', () => {
  const { registry, sent, advance } = makeRegistry();
  registry.join(u('p1'), { preferredTeam: 'RED' });
  assert.equal(registry.command(u('p1'), 'SERANG'), true);
  assert.equal(registry.command(u('p1'), 'SERANG'), false); // 2s cooldown
  assert.equal(registry.command(u('p1'), 'TAHAN'), true); // separate cooldown
  assert.equal(registry.command(u('p1'), 'COUNTER'), false); // alias = TAHAN, 5s
  advance(2000);
  assert.equal(registry.command(u('p1'), 'TROLL'), true); // alias = SERANG
  advance(3000);
  assert.equal(registry.command(u('p1'), 'TAHAN'), true);
  const commands = ofType(sent, 'BATTLE_COMMAND').map((m) => m.payload);
  assert.deepEqual(commands.map((c) => c.command), ['SERANG', 'TAHAN', 'SERANG', 'TAHAN']);
  assert.ok(commands.every((c) => c.team === 'RED' && c.lane === 0 && c.slot === 'main'));
  assert.equal(registry.command(u('p1'), 'VOTE'), false);
});

test('battle command: unregistered viewer auto-joins first, then attacks', () => {
  const { registry, sent } = makeRegistry();
  assert.equal(registry.command(u('newbie'), 'SERANG'), true);
  assert.deepEqual(sent.map((m) => m.type), ['BATTLE_PLAYER_JOIN', 'BATTLE_COMMAND']);
  assert.equal(registry.stats.autoJoins, 1);
});

test('battle like: accumulates to 500, chaos once, resets, 60s cooldown holds meter', () => {
  const { registry, sent, advance } = makeRegistry();
  registry.like(200);
  registry.like(299);
  registry.like(1);
  let likes = ofType(sent, 'BATTLE_LIKE').map((m) => m.payload);
  assert.deepEqual(likes.map((l) => [l.total, l.chaos]),
    [[200, false], [499, false], [500, true]]);
  assert.ok(likes.every((l) => l.target === 500));
  // Meter reset; during chaos cooldown it holds at target-1.
  registry.like(500);
  likes = ofType(sent, 'BATTLE_LIKE').map((m) => m.payload);
  assert.deepEqual([likes.at(-1).total, likes.at(-1).chaos], [499, false]);
  advance(60000);
  registry.like(1);
  likes = ofType(sent, 'BATTLE_LIKE').map((m) => m.payload);
  assert.deepEqual([likes.at(-1).total, likes.at(-1).chaos], [500, true]);
  // Count per event is capped at the target.
  advance(60000);
  registry.like(99999);
  assert.equal(ofType(sent, 'BATTLE_LIKE').at(-1).payload.count, 500);
});

test('battle gift: tier effects 1-4, adds_win_score false, sender team/lane', () => {
  const { registry, sent, advance } = makeRegistry();
  registry.join(u('p1'), { preferredTeam: 'BLUE' });
  const effects = [];
  for (let tier = 1; tier <= 4; tier += 1) {
    assert.equal(registry.gift(u('p1'), { tier, giftLabel: `Gift ${tier}` }), true);
    effects.push(ofType(sent, 'BATTLE_GIFT').at(-1).payload);
    advance(60000); // clear per-sender + global tier cooldowns
  }
  assert.deepEqual(effects.map((g) => g.effect),
    ['tomato_rain', 'foam', 'sticky_net', 'chaos']);
  assert.ok(effects.every((g) => g.adds_win_score === false
    && g.unknown_gift === false && g.team === 'BLUE' && g.lane === 0));
  // Spectator gift: no slot taken, assigned to the smaller team.
  const before = registry.players.size;
  assert.equal(registry.gift(u('sultan'), { tier: 2, giftLabel: 'Gift sultan' }), true);
  assert.equal(registry.players.size, before);
  assert.equal(ofType(sent, 'BATTLE_GIFT').at(-1).payload.team, 'RED');
});

test('battle gift: unknown gift fires generic tier1 capped per sender + global', () => {
  const { registry, sent, advance } = makeRegistry();
  assert.equal(registry.gift(u('a'), { unknownGift: true, giftLabel: 'Misterius' }), true);
  const gift = ofType(sent, 'BATTLE_GIFT').at(-1).payload;
  assert.equal(gift.tier, 1);
  assert.equal(gift.effect, 'tomato_rain');
  assert.equal(gift.unknown_gift, true);
  assert.equal(gift.adds_win_score, false);
  // Same sender inside 10s and another sender inside global 3s: capped.
  assert.equal(registry.gift(u('a'), { unknownGift: true }), false);
  advance(1000);
  assert.equal(registry.gift(u('b'), { unknownGift: true }), false);
  advance(2000); // global cap over, sender a still capped
  assert.equal(registry.gift(u('b'), { unknownGift: true }), true);
  assert.equal(registry.gift(u('a'), { unknownGift: true }), false);
  advance(10000);
  assert.equal(registry.gift(u('a'), { unknownGift: true }), true);
  // Duplicate event_id never double-fires.
  assert.equal(registry.gift(u('c'), { tier: 1, eventId: 'evt_dup' }), true);
  advance(60000);
  assert.equal(registry.gift(u('c'), { tier: 1, eventId: 'evt_dup' }), false);
});

test('battle pipeline: aliases, follow, like, unknown gift routing; legacy untouched', () => {
  assert.deepEqual(parseCommand('TROLL', { battle: true }), { command: 'SERANG', arg: null });
  assert.deepEqual(parseCommand('!counter', { battle: true }), { command: 'TAHAN', arg: null });
  assert.deepEqual(parseCommand('SERANG'), { command: 'TROLL', arg: null });
  assert.deepEqual(parseCommand('TAHAN'), { command: 'COUNTER', arg: null });

  const sent = [];
  const server = { enqueue: (priority, type, payload) => { sent.push({ priority, type, payload }); return { accepted: true }; } };
  let nowMs = 0;
  const pipeline = new Pipeline({ server, logger: silent, battle: true, now: () => nowMs });
  const chat = (user, text) => pipeline.handleNormalized(
    { type: 'chat', user, data: { text } });
  assert.equal(chat(u('p1'), 'RED'), true);
  nowMs += 3000;
  assert.equal(chat(u('p1'), 'TROLL'), true); // alias -> SERANG
  assert.equal(ofType(sent, 'BATTLE_COMMAND').at(-1).payload.command, 'SERANG');
  assert.equal(pipeline.handleNormalized({ type: 'follow', user: u('fan'), data: {} }), true);
  assert.equal(ofType(sent, 'BATTLE_PLAYER_JOIN').at(-1).payload.slot, 'support');
  assert.equal(pipeline.handleNormalized(
    { type: 'like', user: u('p1'), data: { count: 500 } }), true);
  assert.equal(ofType(sent, 'BATTLE_LIKE').at(-1).payload.chaos, true);
  // Unknown real gift: generic tier-1, labeled, no win score.
  assert.equal(pipeline.handleNormalized({
    type: 'gift', user: u('sultan'), event_id: 'evt_g1',
    data: { gift_key: 'UNVERIFIED_GIFT_ID', gift_label: 'Gift Misterius' },
  }), true);
  const gift = ofType(sent, 'BATTLE_GIFT').at(-1).payload;
  assert.equal(gift.unknown_gift, true);
  assert.equal(gift.adds_win_score, false);
  // Snapshot for WELCOME/MATCH_STATE.
  const snap = pipeline.getBattleSnapshot();
  assert.equal(snap.battle_players.length, 2);
  assert.deepEqual(Object.keys(snap.battle_players[0]).sort(),
    ['lane', 'slot', 'team', 'user_id', 'username']);
});

test('battle config: cooldowns.json battle section loads with canonical fallback', () => {
  const cfg = loadConfig({ logger: silent });
  assert.equal(cfg.battle.serangCooldownSeconds, 2);
  assert.equal(cfg.battle.tahanCooldownSeconds, 5);
  assert.equal(cfg.battle.mainPerTeam, 5);
  assert.equal(cfg.battle.supportPerTeam, 5);
  assert.equal(cfg.battle.unknownGiftPerSenderCooldownSeconds, 10);
  assert.equal(cfg.battle.unknownGiftGlobalCooldownSeconds, 3);
});

test('protocol: BATTLE_* envelope types are valid in protocol 1.0', () => {
  for (const type of ['BATTLE_PLAYER_JOIN', 'BATTLE_COMMAND', 'BATTLE_GIFT', 'BATTLE_LIKE']) {
    assert.ok(MESSAGE_TYPES.includes(type), type);
    const verdict = validateEnvelope(makeMessage(type, { probe: true }));
    assert.equal(verdict.ok, true, type);
    assert.equal(verdict.message.protocol_version, '1.0');
  }
});

test('fixture recorder: sanitizes identity recursively, originals never hit disk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-fixture-'));
  try {
    const recorder = new FixtureRecorder({ dir, logger: silent });
    assert.match(path.basename(recorder.filePath), /^tikfinity-.*\.private\.jsonl$/);
    recorder.record(JSON.stringify({
      event: 'chat',
      data: {
        userId: 'rahasia_id_123', nickname: 'NamaAsliPenonton', comment: 'JOIN',
        profilePictureUrl: 'https://cdn.example.com/avatar.jpg',
        token: 'token-rahasia', user: { uniqueId: 'rahasia_id_123', username: 'NamaAsliPenonton' },
        giftId: 'gift_schema_tetap_ada',
      },
    }));
    recorder.record(JSON.stringify({
      event: 'gift',
      data: { userId: 'rahasia_id_123', nickname: 'NamaAsliPenonton', giftName: 'Gift X' },
    }));
    const { count } = recorder.close();
    assert.equal(count, 2);
    const text = fs.readFileSync(recorder.filePath, 'utf8');
    for (const secret of ['rahasia_id_123', 'NamaAsliPenonton', 'cdn.example.com', 'token-rahasia']) {
      assert.equal(text.includes(secret), false, `leaked: ${secret}`);
    }
    // Schema evidence survives: event names, field names, gift id value.
    assert.ok(text.includes('"event":"chat"'));
    assert.ok(text.includes('gift_schema_tetap_ada'));
    // Stand-ins are consistent across lines for the same viewer.
    const lines = text.trim().split('\n').map((line) => JSON.parse(line));
    assert.equal(lines[0].raw.data.userId, lines[1].raw.data.userId);
    assert.equal(lines[0].raw.data.nickname, lines[1].raw.data.nickname);
    assert.equal(lines[0].raw.data.user.uniqueId, lines[0].raw.data.userId);
    assert.ok(lines[0].received_at);
    // One-shot sanitizer agrees on URL removal inside free text.
    assert.equal(sanitizeValue({ comment: 'lihat https://example.com/x ya' }).comment,
      'lihat [URL_REMOVED] ya');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fixture replay: example file yields battle events, header line skipped', async () => {
  const sent = [];
  const server = { enqueue: (priority, type, payload) => { sent.push({ priority, type, payload }); return { accepted: true }; } };
  const pipeline = new Pipeline({ server, logger: silent, battle: true });
  const summary = await replayFixture({
    filePath: EXAMPLE_FIXTURE_PATH, pipeline, delayMs: 0, logger: silent,
  });
  assert.equal(summary.skippedExample, 1);
  assert.equal(summary.played, 7);
  assert.equal(summary.dropped, 0);
  assert.deepEqual(sent.map((m) => m.type), [
    'BATTLE_PLAYER_JOIN', 'BATTLE_PLAYER_JOIN', 'BATTLE_COMMAND', 'BATTLE_COMMAND',
    'BATTLE_PLAYER_JOIN', 'BATTLE_LIKE', 'BATTLE_GIFT',
  ]);
  assert.equal(ofType(sent, 'BATTLE_LIKE')[0].payload.chaos, true);
  assert.equal(ofType(sent, 'BATTLE_GIFT')[0].payload.unknown_gift, true);
  assert.equal(ofType(sent, 'BATTLE_GIFT')[0].payload.adds_win_score, false);
});

test('battle bridge over WebSocket: WELCOME snapshot + simulator battle events', async () => {
  const bridge = createBridge({
    port: 0, logger: silent, heartbeatMs: 0,
    battle: true, simulate: true, speed: 40, simSpeed: 40, tikfinity: false,
  });
  const port = await bridge.start();
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const received = [];
    ws.on('message', (d) => received.push(JSON.parse(d.toString('utf8'))));
    await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
    ws.send(JSON.stringify(makeMessage('HELLO', { client: 'godot', client_version: '0.3.0' })));
    const deadline = Date.now() + 8000;
    const has = (fn) => received.some(fn);
    while (Date.now() < deadline) {
      if (has((m) => m.event_type === 'BATTLE_GIFT' && m.payload.unknown_gift)) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    const welcome = received.find((m) => m.event_type === 'WELCOME');
    assert.deepEqual(welcome.payload.battle_players, []);
    assert.equal(welcome.payload.tikfinity_status, 'disconnected');
    const snapshot = received.find((m) => m.event_type === 'MATCH_STATE');
    assert.deepEqual(snapshot.payload.battle_players, []);
    assert.equal(snapshot.payload.mode, 'battle');
    const joins = received.filter((m) => m.event_type === 'BATTLE_PLAYER_JOIN');
    assert.equal(joins.filter((m) => m.payload.slot === 'main').length, 10);
    assert.equal(joins.filter((m) => m.payload.slot === 'support').length, 1);
    assert.ok(received.some((m) => m.event_type === 'BATTLE_COMMAND'
      && m.payload.command === 'SERANG'));
    assert.ok(received.some((m) => m.event_type === 'BATTLE_COMMAND'
      && m.payload.command === 'TAHAN'));
    assert.ok(received.some((m) => m.event_type === 'BATTLE_LIKE' && m.payload.chaos));
    const tiers = received.filter((m) => m.event_type === 'BATTLE_GIFT'
      && !m.payload.unknown_gift).map((m) => m.payload.tier).sort();
    assert.deepEqual(tiers, [1, 2, 3, 4]);
    assert.ok(received.filter((m) => m.event_type === 'BATTLE_GIFT')
      .every((m) => m.payload.adds_win_score === false));
    assert.ok(received.every((m) => m.protocol_version === '1.0'));
    ws.close();
  } finally {
    await bridge.close();
  }
});

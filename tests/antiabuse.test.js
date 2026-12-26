'use strict';
// Anti-abuse guards (docs/22) + load behaviour: vote farming decay/cap,
// join burst, chat rate-limit/coalescing, prank shield + revenge bypass,
// counter-opportunity cap, username sanitize/impersonation, gift dedup +
// global tier cooldown, notice throttle, and burst loads (100 gifts,
// 50 JOIN, spam TROLL, stacking on one target, phase change with queued
// gifts). Deterministic: fake clock, manual phase advance.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MatchEngine } = require('../bridge/src/match');
const { Pipeline } = require('../bridge/src/pipeline');
const { EventQueue } = require('../bridge/src/queue');
const {
  VoteGuard, PrankShield, GiftGuard, ChatGuard, sanitizeDisplayName, nameBase,
} = require('../bridge/src/antiabuse');

function makeEngine() {
  const msgs = [];
  let fakeNow = 1_000_000;
  const engine = new MatchEngine({
    emit: (priority, type, payload) => msgs.push({ priority, type, payload }),
    speed: 1, now: () => fakeNow, autoAdvance: false, rng: () => 0,
  });
  return {
    engine, msgs,
    advanceClock: (s) => { fakeNow += s * 1000; },
    ofType: (type) => msgs.filter((m) => m.type === type),
    notices: (name) => msgs.filter(
      (m) => m.type === 'SYSTEM_NOTICE' && m.payload.notice === name),
  };
}
const u = (id, username) => ({ id, username: username || id });

function engineInBattle() {
  const ctx = makeEngine();
  const { engine } = ctx;
  engine.start();
  engine.join(u('r1', 'RedOne'), 'RED');
  engine.join(u('b1', 'BlueOne'), 'BLUE');
  engine.join(u('r2', 'RedTwo'), 'RED');
  engine.join(u('b2', 'BlueTwo'), 'BLUE');
  engine.advancePhase(); engine.advancePhase(); // MATCH
  return ctx;
}

test('vote guard: paced legit votes weigh 1, alt burst loses most value', () => {
  const legit = new VoteGuard();
  const names = ['ani', 'budi', 'citra', 'dodi', 'eka', 'fajar', 'gita', 'hadi',
    'indah', 'joko', 'kiki', 'lala', 'made', 'nina', 'oki', 'putri', 'rani',
    'sari', 'tito', 'umi'];
  let legitTotal = 0;
  names.forEach((name, i) => {
    legitTotal += legit.weightFor({
      voterId: `fan${i}`, username: name, targetId: 't1', nowMs: i * 3000,
    });
  });
  assert.equal(legitTotal, 20); // 20 fans over a minute = 20 effective

  const farm = new VoteGuard();
  let farmTotal = 0;
  for (let i = 0; i < 20; i += 1) {
    farmTotal += farm.weightFor({
      voterId: `alt${i}`, username: `besti${100 + i}`,
      targetId: 't1', nowMs: i * 100,
    });
  }
  assert.ok(farmTotal < 8, `alt farm effective ${farmTotal} should be < 8 of 20`);
  assert.ok(farmTotal > 3, 'soft mitigation: not zeroed entirely');
});

test('vote guard: effective cap per target per window', () => {
  const guard = new VoteGuard();
  let total = 0;
  // Distinct names, paced 0.6s apart: no burst decay, cap must bind.
  for (let i = 0; i < 30; i += 1) {
    total += guard.weightFor({
      voterId: `v${i}`, username: `nama${'abcdefghij'[i % 10]}${'klmnopqrst'[Math.floor(i / 10)]}`,
      targetId: 't1', nowMs: i * 600,
    });
  }
  // First 10s window grants at most the cap (12); later votes add more.
  assert.ok(total <= 12 + 30, `total ${total}`);
  const guard2 = new VoteGuard();
  let firstWindow = 0;
  for (let i = 0; i < 17; i += 1) { // all inside 10s
    firstWindow += guard2.weightFor({
      voterId: `w${i}`, username: `orang${'abcdefghijklmnopq'[i]}`,
      targetId: 't1', nowMs: i * 500,
    });
  }
  assert.ok(firstWindow <= 12.001, `cap window granted ${firstWindow}`);
});

test('engine voting: alt burst cannot outvote legit surge of same size', () => {
  const { engine } = engineInBattle();
  for (let i = 0; i < 20; i += 1) {
    engine.vote(u(`alt${i}`, `besti${100 + i}`), 'RedOne');
  }
  const farmerVotes = engine.players.get('r1').votes;
  assert.ok(farmerVotes < 8, `farmer effective votes ${farmerVotes}`);
  // Revote subtracts the weighted value, not a full vote.
  engine.vote(u('alt0', 'besti100'), 'BlueOne');
  assert.ok(engine.players.get('r1').votes < farmerVotes);
  assert.ok(engine.players.get('b1').votes > 0);
});

test('username sanitize: toxic masked, impersonation flagged, legit untouched', () => {
  assert.deepEqual(sanitizeDisplayName('budi_keren'),
    { display: 'budi_keren', flag: null });
  const toxic = sanitizeDisplayName('anjing123');
  assert.equal(toxic.flag, 'toxic_masked');
  assert.ok(!toxic.display.includes('anjing'));
  const imp = sanitizeDisplayName('rekonstruksi_official');
  assert.equal(imp.flag, 'impersonation_suspect');
  assert.ok(imp.display.includes('(fans)'));
  assert.equal(sanitizeDisplayName('Rekonstruksi').flag, null); // exact host
  assert.equal(sanitizeDisplayName('bu\u0007di\u202eevil').display, 'budievil');
  assert.equal(nameBase('besti123'), 'besti');
  assert.equal(nameBase('Besti_124'), 'besti');
});

test('engine join: toxic name masked on screen, vote by raw name still works', () => {
  const { engine, ofType } = makeEngine();
  engine.start();
  engine.join(u('x1', 'anjing123'), 'RED');
  engine.join(u('b1', 'BlueOne'), 'BLUE');
  const join = ofType('PLAYER_JOIN').find((m) => m.payload.user_id === 'x1');
  assert.equal(join.payload.name_flag, 'toxic_masked');
  assert.ok(!join.payload.username.includes('anjing'));
  engine.advancePhase(); engine.advancePhase();
  assert.equal(engine.vote(u('v1', 'Voter'), 'anjing123'), true);
});

test('prank shield: stacked victim shielded, revenge still lands full', () => {
  const shield = new PrankShield();
  assert.equal(shield.registerHit('t', 0).shielded, false);
  assert.equal(shield.registerHit('t', 1000).shielded, false);
  assert.equal(shield.registerHit('t', 2000).shielded, false); // 3rd hit arms shield
  assert.equal(shield.registerHit('t', 3000).shielded, true);
  assert.equal(shield.registerHit('t', 3000, { bypass: true }).shielded, false);
  assert.equal(shield.registerHit('t', 20000).shielded, false); // expired
});

test('engine stacking: 10 audience trolls on one target get diminished', () => {
  const { engine, ofType } = engineInBattle();
  // rng () => 0 makes audience troll always pick first pool member.
  for (let i = 0; i < 10; i += 1) engine.troll(u(`aud${i}`, `Aud${i}`));
  const pranks = ofType('PRANK_TRIGGER').map((m) => m.payload);
  assert.equal(pranks.length, 10);
  const shielded = pranks.filter((p) => p.shielded);
  assert.ok(shielded.length >= 5, `shielded ${shielded.length}/10`);
  assert.ok(shielded.every((p) => p.duration_ms < pranks[0].duration_ms));
  // Counter opportunities capped: shielded hits create none.
  const target = engine.players.get(pranks[0].target_user_id);
  assert.ok(target.counterOpportunities <= 3,
    `opportunities ${target.counterOpportunities}`);
  assert.equal(target.revengeReady, true); // victim can still revenge
});

test('counter opportunity cap per sender-target stops ratio dilution', () => {
  const { engine, advanceClock } = engineInBattle();
  // Whale tier-1 spams rival b1 every cooldown; b1 never counters.
  for (let i = 0; i < 12; i += 1) {
    engine.gift(u('r1', 'RedOne'), { tier: 1 });
    advanceClock(6);
  }
  const b1 = engine.players.get('b1');
  assert.ok(b1.counterOpportunities <= 4,
    `opportunities from one sender ${b1.counterOpportunities} <= cap 4`);
});

test('gift guard: dedup replay + arena-wide ultimate cooldown', () => {
  const guard = new GiftGuard();
  assert.equal(guard.check({ eventId: 'g1', tier: 4, nowMs: 0 }), null);
  guard.record({ eventId: 'g1', tier: 4, nowMs: 0 });
  assert.equal(guard.check({ eventId: 'g1', tier: 4, nowMs: 1000 }),
    'duplicate_gift_event');
  assert.equal(guard.check({ eventId: 'g2', tier: 4, nowMs: 1000 }),
    'global_tier_cooldown'); // different whale, same arena window
  assert.equal(guard.check({ eventId: 'g3', tier: 4, nowMs: 21000 }), null);
  assert.equal(guard.check({ eventId: 'g4', tier: 1, nowMs: 1000 }), null);
});

test('engine gift: replayed event_id and chained ultimates rejected', () => {
  const { engine, advanceClock } = engineInBattle();
  assert.equal(engine.gift(u('w1', 'Whale1'), { tier: 4, eventId: 'evt1' }), true);
  assert.equal(engine.gift(u('w1', 'Whale1'), { tier: 4, eventId: 'evt1' }), false);
  advanceClock(46); // per-sender cooldown over, global 20s also over
  assert.equal(engine.gift(u('w2', 'Whale2'), { tier: 4, eventId: 'evt2' }), true);
  assert.equal(engine.gift(u('w3', 'Whale3'), { tier: 4, eventId: 'evt3' }), false);
});

test('chat guard: per-user rate limit + coalescing, legit pace untouched', () => {
  const guard = new ChatGuard();
  let allowed = 0;
  for (let i = 0; i < 50; i += 1) {
    if (guard.allow('spammer', 'TROLL', i * 100)) allowed += 1;
  }
  assert.ok(allowed <= 12, `spam allowed ${allowed}/50`);
  assert.ok(guard.stats.coalesced + guard.stats.rateLimited >= 38);
  const legit = new ChatGuard();
  assert.equal(legit.allow('budi', 'JOIN', 0), true);
  assert.equal(legit.allow('budi', 'VOTE RedOne', 2000), true);
  assert.equal(legit.allow('budi', 'TROLL', 5000), true);
  assert.equal(legit.allow('budi', 'COUNTER', 7000), true);
});

test('pipeline: spam TROLL flood is rate-limited before the engine', () => {
  const sent = [];
  const pipeline = new Pipeline({
    server: { enqueue: (p, t, payload) => sent.push({ p, t, payload }) },
    logger: { info: () => {}, warn: () => {}, error: () => {} },
  });
  pipeline.engine.start();
  pipeline.handleChat({ type: 'chat', user: u('r1', 'RedOne'), data: { text: 'RED' } });
  pipeline.handleChat({ type: 'chat', user: u('b1', 'BlueOne'), data: { text: 'BLUE' } });
  pipeline.engine.advancePhase(); pipeline.engine.advancePhase(); // MATCH
  let accepted = 0;
  for (let i = 0; i < 100; i += 1) {
    if (pipeline.handleChat({
      type: 'chat', user: u('spammer', 'Spammer'), data: { text: 'TROLL' },
    })) accepted += 1;
  }
  assert.ok(accepted <= 2, `spam TROLL accepted ${accepted}/100`);
  assert.ok(pipeline.chatGuard.stats.coalesced > 50);
});

test('load: 100 simultaneous gifts, no crash, scores untouched, shield binds', () => {
  const { engine, ofType } = engineInBattle();
  const before = engine.leaderboard();
  let accepted = 0;
  for (let i = 0; i < 100; i += 1) {
    if (engine.gift(u(`gifter${i}`, `Gifter${i}`), { tier: 1, eventId: `g${i}` })) {
      accepted += 1;
    }
  }
  assert.equal(accepted, 100); // distinct senders, tier-1 has no global cap
  assert.equal(ofType('GIFT_EFFECT').length, 100);
  const after = engine.leaderboard();
  // Gift adds no direct score even x100: challenge/voting/activity frozen.
  // (Counter component may move only via counter opportunities created
  // before the shield arms — measured in BALANCING-REPORT.md.)
  for (const entry of after) {
    const prev = before.find((e) => e.user_id === entry.user_id);
    assert.equal(entry.components.challenge, prev.components.challenge);
    assert.equal(entry.components.voting, prev.components.voting);
    assert.equal(entry.components.activity, prev.components.activity);
  }
  const shielded = ofType('GIFT_EFFECT')
    .filter((m) => m.payload.shielded_target_user_ids.length > 0);
  assert.ok(shielded.length > 50, `shielded gifts ${shielded.length}/100`);
});

test('load: 50 JOIN burst fills arena to cap, rest queue, nobody rejected', () => {
  const { engine } = makeEngine();
  engine.start();
  const bases = ['ani', 'budi', 'citra', 'dodi', 'eka', 'fajar', 'gita',
    'hadi', 'indah', 'joko', 'kiki', 'lala', 'made', 'nina', 'oki', 'putri',
    'rani', 'sari', 'tito', 'umi', 'vina', 'wawan', 'xena', 'yoga', 'zaki'];
  for (let i = 0; i < 50; i += 1) {
    engine.join(u(`joiner${i}`, `${bases[i % 25]}${Math.floor(i / 25)}`),
      i % 2 ? 'BLUE' : 'RED');
  }
  assert.equal(engine.activePlayers().length, 24);
  assert.equal(engine.teamPlayers('RED').length, 12);
  assert.equal(engine.teamPlayers('BLUE').length, 12);
  assert.equal([...engine.players.values()].filter((p) => p.queued).length, 26);
});

test('join guard: similar-name flood queues instead of filling arena', () => {
  const { engine } = makeEngine();
  engine.start();
  // 20 alt-like names same base: active cap for the base is 12.
  for (let i = 0; i < 20; i += 1) {
    engine.join(u(`alt${i}`, `besti${100 + i}`), i % 2 ? 'BLUE' : 'RED');
  }
  const activeAlts = engine.activePlayers()
    .filter((p) => nameBase(p.rawUsername) === 'besti').length;
  assert.ok(activeAlts <= 12, `active same-base ${activeAlts}`);
  // A legit distinct name still gets in afterwards.
  engine.join(u('real', 'PenontonAsli'), 'RED');
  assert.equal(engine.players.get('real').active, true);
});

test('notice throttle: repeat nag to same user suppressed, others pass', () => {
  const { engine, notices } = engineInBattle();
  for (let i = 0; i < 10; i += 1) engine.troll(u('r1', 'RedOne')); // cooldown spam
  assert.equal(notices('prank_cooldown').length, 1);
  engine.troll(u('r2', 'RedTwo'));
  engine.troll(u('r2', 'RedTwo'));
  assert.equal(notices('prank_cooldown').length, 2); // different user passes
});

test('phase change with queued gifts: queue priority + TTL stay sane', () => {
  let now = 0;
  const queue = new EventQueue({ maxSize: 500, ttlMs: 30000, now: () => now });
  // 100 gifts + cosmetics flood in during MATCH...
  for (let i = 0; i < 100; i += 1) {
    queue.enqueue({
      event_id: `gift${i}`, priority: 'GIFT',
      message: { event_type: 'GIFT_EFFECT' },
    });
    queue.enqueue({
      event_id: `cos${i}`, priority: 'COSMETIC',
      message: { event_type: 'SYSTEM_NOTICE' },
    });
  }
  // ...phase flips: MATCH_STATE must jump ahead of every queued gift.
  queue.enqueue({
    event_id: 'phase1', priority: 'MATCH_STATE',
    message: { event_type: 'MATCH_STATE' },
  });
  assert.equal(queue.dequeue().event_id, 'phase1');
  // Duplicate gift event_id deduped at queue level too.
  assert.equal(queue.enqueue({
    event_id: 'gift0', priority: 'GIFT', message: {},
  }).accepted, false);
  // Stale gifts expire instead of exploding into the next phase.
  now += 31000;
  assert.equal(queue.peek(), null); // peek purges expired
  assert.equal(queue.size(), 0);
  assert.ok(queue.getStats().droppedExpired >= 199);
});

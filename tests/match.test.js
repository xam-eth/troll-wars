'use strict';
// MatchEngine unit tests: scoring 30/30/25/15, voting, counter window,
// revenge, gift-without-score, phase flow, registry cap/queue, reset.
// Deterministic: fake clock + manual advancePhase(), no real timers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MatchEngine } = require('../bridge/src/match');
const { buildSimulatedScript } = require('../bridge/src/simulator');
const { PRANKS } = require('../bridge/src/constants');

function makeEngine() {
  const msgs = [];
  let fakeNow = 1_000_000;
  const engine = new MatchEngine({
    emit: (priority, type, payload) => msgs.push({ priority, type, payload }),
    speed: 1,
    now: () => fakeNow,
    autoAdvance: false,
    rng: () => 0, // deterministic target picks
  });
  return {
    engine, msgs,
    advanceClock: (seconds) => { fakeNow += seconds * 1000; },
    ofType: (type) => msgs.filter((m) => m.type === type),
    lastOf: (type) => msgs.filter((m) => m.type === type).at(-1),
  };
}
const u = (id, username) => ({ id, username: username || id });

// Start a match with 2 RED + 2 BLUE and walk to MATCH (rivalry paired).
function engineInBattle() {
  const ctx = makeEngine();
  const { engine } = ctx;
  engine.start(); // CHALLENGE
  engine.join(u('r1', 'RedOne'), 'RED');
  engine.join(u('b1', 'BlueOne'), 'BLUE');
  engine.join(u('r2', 'RedTwo'), 'RED');
  engine.join(u('b2', 'BlueTwo'), 'BLUE');
  engine.advancePhase(); // JOIN
  engine.advancePhase(); // MATCH
  return ctx;
}

test('phase flow: CHALLENGE>JOIN>MATCH>REVENGE>FINAL_CHAOS>RESULT>CHALLENGE round 2', () => {
  const { engine, ofType } = engineInBattle();
  assert.equal(engine.state, 'MATCH');
  const seen = ['CHALLENGE', 'JOIN', 'MATCH'];
  for (const expected of ['REVENGE', 'FINAL_CHAOS', 'RESULT']) {
    engine.advancePhase();
    assert.equal(engine.state, expected);
    seen.push(expected);
  }
  assert.ok(ofType('RESULT').length === 1);
  engine.advancePhase(); // reset -> round 2
  assert.equal(engine.state, 'CHALLENGE');
  assert.equal(engine.round, 2);
  const states = ofType('MATCH_STATE').map((m) => m.payload.state);
  assert.deepEqual(states, [...seen, 'CHALLENGE']);
  // Snapshot carries HUD timer fields.
  const snap = ofType('MATCH_STATE').at(-1).payload;
  assert.equal(snap.phase_duration_seconds, 15);
  assert.equal(snap.match_id, 'match_2');
  assert.equal(snap.players.length, 4);
});

test('JOIN with <2 players loops back to CHALLENGE instead of battle', () => {
  const { engine } = makeEngine();
  engine.start();
  engine.join(u('solo', 'Solo'), 'RED');
  engine.advancePhase(); // JOIN
  engine.advancePhase(); // not enough -> CHALLENGE again
  assert.equal(engine.state, 'CHALLENGE');
  assert.equal(engine.round, 1);
});

test('registry: max 12/team active, overflow queued, promoted after reset', () => {
  const { engine, ofType } = makeEngine();
  engine.start();
  for (let i = 1; i <= 13; i += 1) engine.join(u(`r${i}`, `Red${i}`), 'RED');
  engine.join(u('b1', 'Blue1'), 'BLUE');
  assert.equal(engine.teamPlayers('RED').length, 12);
  const queuedJoin = ofType('PLAYER_JOIN').find((m) => m.payload.user_id === 'r13');
  assert.equal(queuedJoin.payload.queued, true);
  // Walk the whole match; reset promotes r13 only if a slot frees up.
  engine.advancePhase(); engine.advancePhase(); // MATCH
  engine.leave('r1');
  engine.advancePhase(); engine.advancePhase(); engine.advancePhase(); // RESULT
  engine.advancePhase(); // CHALLENGE round 2 -> promote
  assert.equal(engine.players.get('r13').active, true);
  assert.equal(engine.teamPlayers('RED').length, 12);
});

test('rivalry pairing: slot order, mutual pairs, troll targets rival', () => {
  const { engine, lastOf } = engineInBattle();
  assert.deepEqual(engine.rivalryPairs().map((p) => [p.red_username, p.blue_username]),
    [['RedOne', 'BlueOne'], ['RedTwo', 'BlueTwo']]);
  engine.troll(u('r1', 'RedOne'), 'GIANT_HEAD');
  const prank = lastOf('PRANK_TRIGGER').payload;
  assert.equal(prank.prank_id, 'GIANT_HEAD');
  assert.equal(prank.target_user_id, 'b1');
  assert.equal(prank.counter_window_seconds, 5);
});

test('scoring formula 30/30/25/15 with exact components; gift adds nothing', () => {
  const { engine, advanceClock } = makeEngine();
  engine.start(); // CHALLENGE
  engine.join(u('r1', 'RedOne'), 'RED');
  engine.join(u('b1', 'BlueOne'), 'BLUE');
  // TEBAK KATA KILAT soal 1 ronde 1 = TOMAT; jawab seketika = 10 poin.
  assert.equal(engine.challengeAnswer(u('r1', 'RedOne'), 'TOMAT'), true);
  engine.advancePhase(); engine.advancePhase(); // MATCH
  // r1 trolls b1, b1 counters successfully.
  engine.troll(u('r1', 'RedOne'), 'TOMATO_RAIN');
  advanceClock(2); // inside 5s counter window
  assert.equal(engine.counter(u('b1', 'BlueOne')), true);
  // Votes: 3 viewers vote r1, 1 votes b1.
  engine.vote(u('v1', 'V1'), 'RedOne');
  engine.vote(u('v2', 'V2'), 'RedOne');
  engine.vote(u('v3', 'V3'), 'RedOne');
  engine.vote(u('v4', 'V4'), 'BlueOne');
  const before = engine.leaderboard();
  const r1 = before.find((e) => e.user_id === 'r1');
  const b1 = before.find((e) => e.user_id === 'b1');
  // r1: challenge 10/10=100, voting 3/max(3,3)=100, counter: targeted by
  // counter-back? No: counter-back opens no opportunity -> neutral 50.
  // activity: EARLY 1 + MATCH troll 1 = 2 -> 100*2/11.
  assert.equal(r1.components.challenge, 100);
  assert.equal(r1.components.voting, 100);
  assert.equal(r1.components.counter, 50);
  assert.equal(r1.total, Math.round((0.3 * 100 + 0.3 * 100 + 0.25 * 50 + 0.15 * (200 / 11)) * 100) / 100);
  // b1: challenge 0, voting 1/3, counter 1/1=100, activity EARLY+counter=2.
  assert.equal(b1.components.counter, 100);
  assert.equal(b1.components.voting, 33.33);
  // Gift tier 4 from a sultan must not move any total.
  advanceClock(10);
  assert.equal(engine.gift(u('sultan', 'Sultan'), { tier: 4 }), true);
  const after = engine.leaderboard();
  for (const entry of after) {
    assert.equal(entry.total, before.find((e) => e.user_id === entry.user_id).total,
      `gift changed score of ${entry.username}`);
  }
});

test('voting: revote replaces, self-vote rejected, unknown target rejected, closed at RESULT', () => {
  const { engine, ofType } = engineInBattle();
  assert.equal(engine.vote(u('v1', 'V1'), 'RedOne'), true);
  assert.equal(engine.vote(u('v1', 'V1'), 'BlueOne'), true); // replace
  assert.equal(engine.players.get('r1').votes, 0);
  assert.equal(engine.players.get('b1').votes, 1);
  assert.equal(ofType('VOTE_CAST').at(-1).payload.replaced, true);
  assert.equal(engine.vote(u('r1', 'RedOne'), 'RedOne'), false); // self
  assert.equal(engine.vote(u('v2', 'V2'), 'Nobody'), false);
  engine.advancePhase(); engine.advancePhase(); engine.advancePhase(); // RESULT
  assert.equal(engine.vote(u('v3', 'V3'), 'RedOne'), false);
});

test('counter window: success inside 5s, failure after expiry, no chain window', () => {
  const { engine, advanceClock, ofType } = engineInBattle();
  engine.troll(u('r1', 'RedOne'), 'STICKY_NET'); // -> b1, window opens
  advanceClock(6); // window closed
  assert.equal(engine.counter(u('b1', 'BlueOne')), false);
  assert.equal(engine.players.get('b1').counterSuccess, 0);
  advanceClock(3); // r1 prank cooldown (8s) over
  engine.troll(u('r1', 'RedOne'), 'WIND_BLAST');
  advanceClock(4); // inside window
  assert.equal(engine.counter(u('b1', 'BlueOne')), true);
  const counter = ofType('COUNTER_TRIGGER').at(-1).payload;
  assert.equal(counter.target_user_id, 'r1');
  assert.equal(counter.countered_prank_id, 'WIND_BLAST');
  // Attacker cannot counter the counter-back.
  assert.equal(engine.counter(u('r1', 'RedOne')), false);
  const b1 = engine.leaderboard().find((e) => e.user_id === 'b1');
  assert.equal(b1.counter_success, 1);
  assert.equal(b1.counter_opportunities, 2);
  assert.equal(b1.components.counter, 50);
});

test('revenge: only in REVENGE phase, needs right, once per phase, hits attacker', () => {
  const { engine, ofType } = engineInBattle();
  engine.troll(u('r1', 'RedOne'), 'GIANT_HEAD'); // b1 gains revenge right
  assert.equal(engine.revenge(u('b1', 'BlueOne')), false); // still MATCH
  engine.advancePhase(); // REVENGE
  assert.equal(engine.revenge(u('r2', 'RedTwo')), false); // never pranked
  assert.equal(engine.revenge(u('b1', 'BlueOne'), 'FOAM_EXPLOSION'), true);
  const revenge = ofType('REVENGE_TRIGGER').at(-1).payload;
  assert.equal(revenge.target_user_id, 'r1');
  assert.equal(revenge.prank_id, 'FOAM_EXPLOSION');
  assert.equal(engine.revenge(u('b1', 'BlueOne')), false); // already used
});

test('prank cooldown 8s per sender; phase gating for troll/gift', () => {
  const { engine, advanceClock } = makeEngine();
  engine.start(); // CHALLENGE: troll ditolak (tebak kata), gift rejected
  engine.join(u('r1', 'RedOne'), 'RED');
  engine.join(u('b1', 'BlueOne'), 'BLUE');
  assert.equal(engine.gift(u('s', 'S'), { tier: 1 }), false);
  engine.advancePhase(); // JOIN: troll rejected
  assert.equal(engine.troll(u('r1', 'RedOne')), false);
  engine.advancePhase(); // MATCH
  assert.equal(engine.troll(u('r1', 'RedOne')), true);
  assert.equal(engine.troll(u('r1', 'RedOne')), false); // cooldown
  advanceClock(8);
  assert.equal(engine.troll(u('r1', 'RedOne')), true);
});

test('gift tiers: 1-2 single target, 3-4 whole opponent team, tier4 chaos flag', () => {
  const { engine, ofType, advanceClock } = engineInBattle();
  engine.gift(u('r1', 'RedOne'), { tier: 1 });
  let gift = ofType('GIFT_EFFECT').at(-1).payload;
  assert.deepEqual(gift.target_user_ids, ['b1']); // rival
  assert.equal('score' in gift, false);
  advanceClock(6);
  engine.gift(u('sultan', 'Sultan'), { tier: 3 }); // rng 0 -> RED team
  gift = ofType('GIFT_EFFECT').at(-1).payload;
  assert.equal(gift.target_team, 'RED');
  assert.equal(gift.target_user_ids.length, 2);
  engine.gift(u('sultan', 'Sultan'), { tier: 4 });
  gift = ofType('GIFT_EFFECT').at(-1).payload;
  assert.equal(gift.chaos, true);
  assert.equal(gift.prank_id, 'FOAM_EXPLOSION');
});

test('like meter: 500 triggers Community Chaos + reset, cooldown holds meter', () => {
  const { engine, ofType, advanceClock } = engineInBattle();
  engine.addLikes(300);
  assert.equal(ofType('COMMUNITY_CHAOS').length, 0);
  engine.addLikes(250);
  assert.equal(ofType('COMMUNITY_CHAOS').length, 1);
  assert.equal(engine.likeCurrent, 0);
  engine.addLikes(600); // inside 60s cooldown: held at 499, no second chaos
  assert.equal(ofType('COMMUNITY_CHAOS').length, 1);
  assert.equal(engine.likeCurrent, 499);
  advanceClock(61);
  engine.addLikes(1);
  assert.equal(ofType('COMMUNITY_CHAOS').length, 2);
});

test('result: winner + winning team + breakdown; reset clears scores and votes', () => {
  const { engine, ofType } = engineInBattle();
  engine.vote(u('v1', 'V1'), 'RedOne');
  engine.vote(u('v2', 'V2'), 'RedOne');
  engine.vote(u('v3', 'V3'), 'RedOne');
  engine.advancePhase(); engine.advancePhase(); engine.advancePhase(); // RESULT
  const result = ofType('RESULT').at(-1).payload;
  assert.equal(result.winner_username, 'RedOne');
  assert.ok(['RED', 'BLUE'].includes(result.winning_team));
  assert.equal(result.entries.length, 4);
  assert.ok(result.entries[0].components);
  engine.advancePhase(); // round 2 CHALLENGE
  assert.equal(engine.players.get('r1').votes, 0);
  assert.equal(engine.votesByVoter.size, 0);
  assert.ok(engine.leaderboard().every((e) => e.votes === 0 && e.challenge_points === 0));
});

test('simulator script: full match shape (14 joins, 12 pranks, gifts 1-4, chaos likes)', () => {
  const script = buildSimulatedScript();
  const texts = script.filter((s) => s.event.type === 'chat').map((s) => s.event.data.text);
  const joins = texts.filter((t) => ['RED', 'BLUE', 'JOIN'].includes(t));
  assert.equal(joins.length, 14);
  const prankTrolls = texts.filter((t) => t.startsWith('TROLL ')).map((t) => t.slice(6));
  for (const prank of PRANKS) assert.ok(prankTrolls.includes(prank), `missing prank ${prank}`);
  const gifts = script.filter((s) => s.event.type === 'gift').map((s) => s.event.data.simulated_tier);
  assert.deepEqual(gifts.sort(), [1, 2, 3, 4]);
  const likes = script.filter((s) => s.event.type === 'like')
    .reduce((sum, s) => sum + s.event.data.count, 0);
  assert.ok(likes >= 500);
  assert.ok(texts.some((t) => t.startsWith('REVENGE')));
  assert.ok(texts.some((t) => t === 'COUNTER'));
  assert.ok(texts.filter((t) => t.startsWith('VOTE ')).length >= 8);
  // Every scripted event lands inside its intended phase window.
  for (const step of script) assert.ok(step.at >= 0 && step.at < 120, `event at ${step.at}`);
});

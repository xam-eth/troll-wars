'use strict';
// Config loader (temp dirs only — real config/ never mutated), TEBAK KATA
// KILAT challenge mechanic, and diegetic/non-diegetic audio mapping.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadConfig, canonicalConfig } = require('../bridge/src/config');
const { MatchEngine } = require('../bridge/src/match');
const { Pipeline } = require('../bridge/src/pipeline');
const { PRANKS } = require('../bridge/src/constants');
const { AUDIO_MAP, PRANK_SFX, EVENT_AUDIO } = require('../bridge/src/audio');
const { questionsForRound, pointsFor, scramble } = require('../bridge/src/challenge');

function tempConfigDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-config-'));
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name),
      typeof content === 'string' ? content : JSON.stringify(content));
  }
  return dir;
}
function makeEngine(config) {
  const msgs = [];
  let fakeNow = 1_000_000;
  const engine = new MatchEngine({
    emit: (priority, type, payload) => msgs.push({ priority, type, payload }),
    speed: 1, now: () => fakeNow, autoAdvance: false, rng: () => 0, config,
  });
  return {
    engine, msgs,
    advanceClock: (s) => { fakeNow += s * 1000; },
    notices: (name) => msgs.filter((m) => m.type === 'SYSTEM_NOTICE' && m.payload.notice === name),
  };
}
const u = (id, username) => ({ id, username: username || id });

test('config: real config/*.json loads with canonical values', () => {
  const cfg = loadConfig({});
  assert.deepEqual(cfg.phaseDurations,
    { CHALLENGE: 15, JOIN: 15, MATCH: 45, REVENGE: 30, FINAL_CHAOS: 15, RESULT: 10 });
  assert.deepEqual(cfg.scoreWeights, { challenge: 0.3, voting: 0.3, counter: 0.25, activity: 0.15 });
  assert.equal(cfg.maxPlayers, 24);
  assert.equal(cfg.maxPerTeam, 12);
  assert.equal(cfg.likeTarget, 500);
  assert.equal(cfg.cooldowns.prank, 8);
  assert.deepEqual(cfg.cooldowns.giftTier, { 1: 5, 2: 10, 3: 20, 4: 45 });
  assert.equal(cfg.giftMappings.length, 0); // placeholder disabled, safe
  assert.ok(Object.values(cfg.sources).every((v) => v === 'loaded'));
});

test('config: temp config changes engine behaviour (phases, weights, caps, like, cooldown)', () => {
  const dir = tempConfigDir({
    'game_rules.json': {
      phases: [
        { id: 'CHALLENGE', state: 'CHALLENGE', duration_seconds: 30 },
        { id: 'TROLL_BATTLE', state: 'MATCH', duration_seconds: 60 },
      ],
      scoring_weights_percent: { challenge: 50, voting: 20, counter: 20, activity: 10, gift: 99 },
      players: { max_active_players: 4, max_players_per_team: 2 },
      like_meter: { likes_to_trigger: 10, cooldown_seconds: 5 },
    },
    'cooldowns.json': { prank_cooldown_seconds_per_sender: 1, counter_window_seconds: 9 },
    'teams.json': { max_active_players: 4, teams: [{ id: 'RED', capacity: 2 }, { id: 'BLUE', capacity: 2 }] },
  });
  const cfg = loadConfig({ dir });
  assert.equal(cfg.phaseDurations.CHALLENGE, 30);
  assert.equal(cfg.phaseDurations.MATCH, 60);
  assert.equal(cfg.phaseDurations.JOIN, 15); // untouched field = canonical
  assert.equal(cfg.scoreWeights.challenge, 0.5);
  assert.equal(cfg.maxPlayers, 4);
  assert.equal(cfg.likeTarget, 10);
  assert.equal(cfg.cooldowns.prank, 1);
  assert.equal(cfg.cooldowns.counterWindow, 9);

  const { engine, msgs } = makeEngine(cfg);
  engine.start();
  assert.equal(engine.snapshot().phase_duration_seconds, 30); // config phase
  assert.equal(engine.challenge.windowSeconds, 10); // 30s / 3 soal
  for (let i = 1; i <= 3; i += 1) engine.join(u(`r${i}`, `Red${i}`), 'RED');
  assert.equal(engine.teamPlayers('RED').length, 2); // config cap 2/team
  engine.join(u('b1', 'Blue1'), 'BLUE');
  engine.advancePhase(); engine.advancePhase(); // MATCH
  assert.equal(engine.troll(u('r1', 'Red1')), true);
  const prank = msgs.filter((m) => m.type === 'PRANK_TRIGGER').at(-1).payload;
  assert.equal(prank.counter_window_seconds, 9); // config counter window
  engine.addLikes(10); // config like target
  assert.ok(msgs.some((m) => m.type === 'COMMUNITY_CHAOS'));
  // Gift weight in config is forced to 0 in SCORE_UPDATE.
  const score = msgs.filter((m) => m.type === 'SCORE_UPDATE').at(-1).payload;
  assert.equal(score.weights.gift, 0);
  assert.equal(score.weights.challenge, 50);
});

test('config: corrupt/missing files fall back to canonical, warn, never crash', () => {
  const warnings = [];
  const logger = { warn: (m, f) => warnings.push([m, f]), info: () => {} };
  const dir = tempConfigDir({
    'game_rules.json': '{ rusak total',
    'cooldowns.json': { prank_cooldown_seconds_per_sender: 'bukan angka' },
    // gifts/pranks/teams/performance missing entirely
  });
  const cfg = loadConfig({ dir, logger });
  const canon = canonicalConfig();
  assert.deepEqual(cfg.phaseDurations, canon.phaseDurations);
  assert.equal(cfg.cooldowns.prank, canon.cooldowns.prank);
  assert.equal(cfg.sources['game_rules.json'], 'fallback');
  assert.equal(cfg.sources['gifts.json'], 'fallback');
  assert.ok(warnings.some(([m]) => m === 'config_fallback'));
  const { engine } = makeEngine(cfg);
  engine.start();
  assert.equal(engine.state, 'CHALLENGE'); // still playable
});

test('config: gift mapping only fires when enabled + verified id', () => {
  const dir = tempConfigDir({
    'gifts.json': {
      gifts: [
        { gift_id: 'UNVERIFIED_GIFT_ID', tier: 4, enabled: true, prank_id: 'FOAM_EXPLOSION' },
        { gift_id: 'gift_nyata_123', tier: 2, enabled: false, prank_id: 'GIANT_HEAD' },
        { gift_id: 'gift_nyata_456', tier: 3, enabled: true, prank_id: 'STICKY_NET' },
      ],
    },
  });
  const cfg = loadConfig({ dir });
  assert.deepEqual(cfg.giftMappings,
    [{ gift_id: 'gift_nyata_456', tier: 3, prank_id: 'STICKY_NET' }]);
  // Pipeline routes the verified gift, ignores placeholder/disabled ones.
  const sent = [];
  const pipeline = new Pipeline({
    server: { enqueue: (p, t, payload) => sent.push({ p, t, payload }) },
    logger: { info: () => {}, warn: () => {}, error: () => {}, child: () => null },
    config: cfg,
  });
  pipeline.engine.start();
  pipeline.engine.join(u('r1', 'Red1'), 'RED');
  pipeline.engine.join(u('b1', 'Blue1'), 'BLUE');
  pipeline.engine.advancePhase(); pipeline.engine.advancePhase(); // MATCH
  const giftEvent = (key) => ({
    type: 'gift', user: u('sultan', 'Sultan'), data: { gift_key: key },
  });
  assert.equal(pipeline.handleGift(giftEvent('UNVERIFIED_GIFT_ID')), false);
  assert.equal(pipeline.handleGift(giftEvent('gift_nyata_123')), false);
  assert.equal(pipeline.handleGift(giftEvent('gift_nyata_456')), true);
  const gift = sent.filter((m) => m.t === 'GIFT_EFFECT').at(-1).payload;
  assert.equal(gift.tier, 3);
  assert.equal(gift.prank_id, 'STICKY_NET');
});

test('challenge: tebak kata — speed points, one score per player, wrong cooldown', () => {
  const { engine, advanceClock, notices } = makeEngine();
  engine.start(); // CHALLENGE, soal 1 = TOMAT (deterministic round 1)
  assert.equal(engine.challengeSnapshot().clue.includes('Merah'), true);
  assert.notEqual(engine.challengeSnapshot().scrambled, 'TOMAT');
  engine.join(u('r1', 'RedOne'), 'RED');
  engine.join(u('b1', 'BlueOne'), 'BLUE');
  // Wrong guess + immediate retry throttled by wrong-answer cooldown.
  assert.equal(engine.challengeAnswer(u('b1', 'BlueOne'), 'KUCING'), false);
  assert.equal(engine.challengeAnswer(u('b1', 'BlueOne'), 'TOMAT'), false); // cooldown blocks all
  advanceClock(2.1);
  assert.equal(engine.challengeAnswer(u('b1', 'BlueOne'), 'TOMAT'), true);
  assert.equal(engine.players.get('b1').challengePoints, 8); // speed decay at 2.1s/5s
  assert.equal(engine.challengeAnswer(u('r1', 'RedOne'), 'tomat'), true); // 2nd correct
  assert.equal(engine.players.get('r1').challengePoints, 5);
  // Soal 2 (BADUT) after window expiry; b1 already scored this round.
  advanceClock(3.0); // t=5.1 -> soal 2
  assert.equal(engine.challengeAnswer(u('b1', 'BlueOne'), 'BADUT'), false);
  assert.ok(notices('challenge_already_scored').length >= 1);
  advanceClock(4); // t=9.1, late in soal-2 window
  engine.join(u('r2', 'RedTwo'), 'RED');
  assert.equal(engine.challengeAnswer(u('r2', 'RedTwo'), 'BADUT'), true);
  assert.equal(engine.players.get('r2').challengePoints, 7); // speed decay 10->6
  // Challenge component: 8/10=80, 5/10=50, 7/10=70.
  const board = engine.leaderboard();
  assert.equal(board.find((e) => e.user_id === 'b1').components.challenge, 80);
  assert.equal(board.find((e) => e.user_id === 'r1').components.challenge, 50);
  // Winners announced when JOIN starts.
  advanceClock(6); engine.advancePhase(); // JOIN
  const winners = notices('challenge_winners').at(-1);
  assert.ok(winners.payload.message.includes('BlueOne'));
  assert.ok(winners.payload.message.includes('RedTwo'));
});

test('challenge: timeout reveals answer, chat word routes via pipeline, TROLL no longer taps', () => {
  const { engine, advanceClock, notices } = makeEngine();
  engine.start();
  engine.join(u('r1', 'RedOne'), 'RED');
  assert.equal(engine.troll(u('r1', 'RedOne')), false); // tap race gone
  assert.equal(engine.players.get('r1').challengePoints, 0);
  advanceClock(16); // all 3 windows expire
  assert.equal(engine.challengeAnswer(u('r1', 'RedOne'), 'TOMAT'), false);
  assert.equal(notices('challenge_timeout').length, 3);
  assert.equal(engine.challengeSnapshot().finished, true);

  // Pipeline: plain chat word during CHALLENGE = answer (auto-join too).
  const sent = [];
  const pipeline = new Pipeline({
    server: { enqueue: (p, t, payload) => sent.push({ p, t, payload }) },
    logger: { info: () => {}, warn: () => {}, error: () => {}, child: () => null },
  });
  pipeline.engine.start();
  const ok = pipeline.handleNormalized({
    type: 'chat', user: u('baru', 'PenontonBaru'), data: { text: 'TOMAT' },
  });
  assert.equal(ok, true);
  assert.equal(pipeline.engine.players.get('baru').active, true);
  assert.ok(pipeline.engine.players.get('baru').challengePoints > 0);
});

test('challenge: question bank rotation + points curve are sane', () => {
  assert.deepEqual(questionsForRound(1, 3).map((q) => q.word), ['TOMAT', 'BADUT', 'BUSA']);
  assert.deepEqual(questionsForRound(2, 3).map((q) => q.word), ['JARING', 'ANGIN', 'LANTAI']);
  for (const q of questionsForRound(3, 3)) assert.notEqual(q.scrambled, q.word);
  assert.equal(scramble('BUSA').length, 4);
  assert.equal(pointsFor(0, 0, 5), 10);
  assert.equal(pointsFor(0, 5, 5), 6);
  assert.equal(pointsFor(1, 0, 5), 5);
  assert.equal(pointsFor(2, 0, 5), 3);
  assert.equal(pointsFor(9, 0, 5), 2);
});

test('audio mapping: every prank has diegetic SFX, music/announcer non-diegetic', () => {
  for (const prank of PRANKS) {
    assert.equal(PRANK_SFX[prank], `sfx_prank_${prank.toLowerCase()}`);
  }
  assert.equal(Object.keys(AUDIO_MAP.diegetic.prank).length, 12);
  for (const key of ['crowd_cheer', 'gift_in', 'chaos', 'counter_sting', 'revenge_sting']) {
    assert.ok(AUDIO_MAP.diegetic[key], `missing diegetic ${key}`);
  }
  for (const key of ['music_loop', 'music_chaos', 'winner_jingle', 'countdown_beep', 'announcer']) {
    assert.ok(AUDIO_MAP.non_diegetic[key], `missing non-diegetic ${key}`);
  }
  // No overlap: a cue is diegetic XOR non-diegetic.
  const diegeticIds = new Set(Object.values(AUDIO_MAP.diegetic)
    .flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v))));
  for (const id of Object.values(AUDIO_MAP.non_diegetic)) {
    assert.equal(diegeticIds.has(id), false, `${id} in both categories`);
  }
  for (const event of ['PRANK_TRIGGER', 'GIFT_EFFECT', 'COMMUNITY_CHAOS', 'RESULT']) {
    assert.ok(EVENT_AUDIO[event], `missing event audio ${event}`);
  }
});

'use strict';
// Simulator: one full realistic match scripted in MATCH SECONDS so it stays
// in sync with the MatchEngine phases (CHALLENGE 0-15, JOIN 15-30,
// MATCH/TROLL_BATTLE 30-75, REVENGE 75-105, FINAL_CHAOS 105-120,
// RESULT 120-130) at any speed. Set TW_SIM_SPEED (or TW_SPEED) to the same
// value as the bridge TW_SPEED; TW_SIM_SPEED=20 plays the match in ~6.5s.
// These are OUR invented test viewers (sim_*), not TikFinity payloads.
const { PRANKS } = require('./constants');

function simUser(n, name) { return { id: `sim_user_${n}`, username: name }; }

// 14 players, 7 RED vs 7 BLUE. Join order fixes slots + rivalry pairs:
// RED  BestiMerah KakTroll SultanGift MieAyam BolaKaret RatuChaos TukangLike
// BLUE RivalBiru PenontonSetia TimHore KopiPahit RajaPrank AnakSenja KaptenBusa
const NAMES = [
  'BestiMerah', 'RivalBiru', 'KakTroll', 'PenontonSetia', 'SultanGift', 'TimHore',
  'MieAyam', 'KopiPahit', 'BolaKaret', 'RajaPrank', 'RatuChaos', 'AnakSenja',
  'TukangLike', 'KaptenBusa',
];
const PLAYERS = NAMES.map((name, i) => simUser(i + 1, name));
const VIEWERS = {
  vina: simUser(101, 'VinaVote'), dodi: simUser(102, 'DodiVote'),
  sari: simUser(103, 'SariVote'), sultan: simUser(104, 'SultanBeneran'),
};

// Returns [{ at: matchSeconds, event: normalizedEvent }] sorted by time.
function buildSimulatedScript() {
  const script = [];
  const chat = (at, user, text) => script.push({
    at, event: { source: 'simulator', type: 'chat', received_at: new Date().toISOString(), user, data: { text } },
  });
  const gift = (at, user, tier, prank) => script.push({
    at,
    event: {
      source: 'simulator', type: 'gift', received_at: new Date().toISOString(), user,
      data: {
        gift_key: `SIMULATED_TIER_${tier}`, gift_label: `Simulated tier ${tier} gift`,
        simulated_tier: tier, simulated_prank: prank, count: 1,
      },
    },
  });
  const like = (at, user, count) => script.push({
    at, event: { source: 'simulator', type: 'like', received_at: new Date().toISOString(), user, data: { count } },
  });
  const p = (n) => PLAYERS[n - 1];

  // CHALLENGE (0-15): TEBAK KATA KILAT, 3 soal (jendela 0-5/5-10/10-15).
  // Round-1 words are deterministic from the bank: TOMAT, BADUT, BUSA.
  for (let n = 1; n <= 6; n += 1) chat(n * 0.5, p(n), n % 2 === 1 ? 'RED' : 'BLUE');
  chat(1.2, p(2), 'KUCING'); // tebakan salah -> cooldown tebakan
  chat(2.0, p(1), 'TOMAT'); // benar pertama soal 1 (poin kecepatan)
  chat(3.0, p(2), 'tomat'); // benar kedua, case-insensitive
  chat(6.5, p(3), 'BADUT'); // benar pertama soal 2
  chat(7.5, p(4), 'BADUT');
  chat(8.5, p(1), 'BADUT'); // sudah dapat poin ronde ini -> ditolak anti-spam
  chat(11.0, p(5), 'BUSA'); // benar pertama soal 3
  chat(12.0, p(6), 'BUSA');

  // JOIN (15-30): 8 more players (14 total, 7v7), first votes.
  for (let n = 7; n <= 14; n += 1) chat(9 + n, p(n), n % 2 === 1 ? 'RED' : 'BLUE');
  chat(25, VIEWERS.vina, 'VOTE BestiMerah');
  chat(26, p(7), 'VOTE BestiMerah');
  chat(27, p(8), 'VOTE RivalBiru');

  // MATCH (30-75): all 12 pranks back to back, distinct senders (cooldown 8s),
  // each aimed at the sender's personal rival by the engine.
  for (let i = 0; i < 12; i += 1) chat(32 + i * 3, p(i + 1), `TROLL ${PRANKS[i]}`);
  // Counters inside the 5s window: p1 after troll#2, p6 after #5, p10 after #9.
  chat(36, p(1), 'COUNTER');
  chat(45, p(6), 'COUNTER');
  chat(57, p(10), 'COUNTER');
  chat(70, p(14), 'COUNTER'); // no open window: honest failed counter
  // Votes + likes building up.
  chat(40, p(9), 'VOTE BestiMerah');
  chat(43, p(10), 'VOTE RivalBiru');
  chat(48, VIEWERS.dodi, 'VOTE BestiMerah');
  chat(52, p(11), 'VOTE KakTroll');
  chat(58, p(12), 'VOTE BestiMerah');
  chat(62, VIEWERS.sari, 'VOTE TimHore');
  like(50, p(4), 120);
  like(60, p(6), 130);
  // Gift tier 1 (player -> rival) and tier 2 (spectator sultan).
  gift(68, p(5), 1, 'TOMATO_RAIN');
  gift(71, VIEWERS.sultan, 2, 'CLOWN_TRANSFORM');

  // REVENGE (75-105): three pranked players cash their revenge right,
  // last pair finally trades blows, gift tier 3 hits the whole BLUE team.
  chat(78, p(2), 'REVENGE GIANT_HEAD');
  chat(84, p(6), 'REVENGE STICKY_NET');
  chat(90, p(10), 'REVENGE WIND_BLAST');
  chat(94, p(13), 'TROLL GIANT_HEAD');
  chat(95, p(14), 'COUNTER');
  gift(98, p(7), 3, 'STICKY_NET');
  chat(100, p(13), 'VOTE BestiMerah');
  chat(102, p(14), 'VOTE RivalBiru');
  chat(103, VIEWERS.dodi, 'VOTE KakTroll'); // revote replaces previous

  // FINAL_CHAOS (105-120): gift tier 4 ultimate chaos, likes cross 500 ->
  // Community Chaos, closing troll + final votes before scores freeze.
  gift(108, VIEWERS.sultan, 4, 'FOAM_EXPLOSION');
  like(109, p(13), 150);
  like(111, VIEWERS.vina, 150); // 250 + 300 = 550 >= 500 -> chaos, meter resets
  chat(113, p(14), 'TROLL SILLY_DANCE');
  chat(114, p(5), 'VOTE BestiMerah');
  chat(115, p(6), 'VOTE RivalBiru');

  return script.sort((a, b) => a.at - b.at);
}

function buildSimulatedEvents() {
  return buildSimulatedScript().map((step) => step.event);
}

// --- Duel 5 Jalur battle simulator -----------------------------------------
// Scripted normalized events (our invented sim_* viewers, not TikFinity
// payloads): 10 JOIN (5 RED main + 5 BLUE main), one follow into support,
// SERANG/TAHAN alternating (aliases TROLL/COUNTER included once), likes
// reaching 500 = chaos, simulated gifts tier 1-4, one unknown gift (the
// generic tier-1 tomato_rain path). Times are script-seconds; run it with
// the same speed as the bridge TW_SPEED so battle cooldowns line up.
function buildBattleSimulatedScript() {
  const script = [];
  const chat = (at, user, text) => script.push({
    at, event: { source: 'simulator', type: 'chat', received_at: new Date().toISOString(), user, data: { text } },
  });
  const follow = (at, user) => script.push({
    at, event: { source: 'simulator', type: 'follow', received_at: new Date().toISOString(), user, data: {} },
  });
  const like = (at, user, count) => script.push({
    at, event: { source: 'simulator', type: 'like', received_at: new Date().toISOString(), user, data: { count } },
  });
  const giftTier = (at, user, tier) => script.push({
    at,
    event: {
      source: 'simulator', type: 'gift', received_at: new Date().toISOString(), user,
      data: {
        gift_key: `SIMULATED_TIER_${tier}`, gift_label: `Simulated tier ${tier} gift`,
        simulated_tier: tier, count: 1,
      },
    },
  });
  const giftUnknown = (at, user) => script.push({
    at,
    event: {
      source: 'simulator', type: 'gift', received_at: new Date().toISOString(), user,
      data: { gift_key: 'SIMULATED_UNKNOWN_GIFT', gift_label: 'Gift simulasi tak dikenal', count: 1 },
    },
  });
  const red = [1, 2, 3, 4, 5].map((n) => ({ id: `sim_battle_red_${n}`, username: `SimMerah${n}` }));
  const blue = [1, 2, 3, 4, 5].map((n) => ({ id: `sim_battle_blue_${n}`, username: `SimBiru${n}` }));
  const supporter = { id: 'sim_battle_support_1', username: 'SimPendukung' };
  const sultan = { id: 'sim_battle_sultan', username: 'SimSultan' };

  // 10 JOIN: main rows fill lane 0-4 on both teams.
  red.forEach((user, i) => chat(0.5 + i, user, 'RED'));
  blue.forEach((user, i) => chat(1 + i, user, 'BLUE'));
  follow(6, supporter); // -> support slot
  // SERANG/TAHAN bergantian per jalur; alias TROLL/COUNTER dicoba sekali.
  for (let lane = 0; lane < 5; lane += 1) {
    chat(7 + lane * 2, red[lane], lane === 0 ? 'TROLL' : 'SERANG');
    chat(8 + lane * 2, blue[lane], lane === 0 ? 'COUNTER' : 'TAHAN');
  }
  chat(18, supporter, 'SERANG'); // support ikut menyerang dari belakang
  like(19, red[0], 250);
  like(20, blue[0], 250); // 500 -> BATTLE_LIKE chaos, meter reset
  giftTier(22, red[1], 1);
  giftTier(24, blue[1], 2);
  giftTier(27, sultan, 3);
  giftTier(31, { id: 'sim_battle_sultan_2', username: 'SimSultanDua' }, 4);
  giftUnknown(34, { id: 'sim_battle_unknown_sender', username: 'SimPengirimGift' });
  chat(36, red[0], 'SERANG'); // cooldown 2 dtk sudah lewat
  chat(37, blue[0], 'TAHAN');
  return script.sort((a, b) => a.at - b.at);
}

function buildBattleSimulatedEvents() {
  return buildBattleSimulatedScript().map((step) => step.event);
}

// Plays a script through the pipeline. speed = script-seconds per real
// second (TW_SIM_SPEED). Legacy delayMs maps to speed=1000/delayMs.
// Returns a cancel function.
function runScript(pipeline, script, { speed, delayMs, logger, onDone, label } = {}) {
  const effectiveSpeed = speed > 0 ? speed : (delayMs > 0 ? 1000 / delayMs : 1);
  const timers = [];
  let cancelled = false;
  logger?.info('simulator_started', { events: script.length, speed: effectiveSpeed, label: label || 'legacy' });
  for (const step of script) {
    const timer = setTimeout(() => {
      if (!cancelled) pipeline.handleNormalized(step.event);
    }, (step.at * 1000) / effectiveSpeed);
    timer.unref?.();
    timers.push(timer);
  }
  const lastAt = script.length ? script[script.length - 1].at : 0;
  const doneTimer = setTimeout(() => {
    if (cancelled) return;
    logger?.info('simulator_finished', { events: script.length, label: label || 'legacy' });
    if (onDone) onDone();
  }, ((lastAt + 1) * 1000) / effectiveSpeed);
  doneTimer.unref?.();
  timers.push(doneTimer);
  return () => { cancelled = true; timers.forEach(clearTimeout); };
}

function runSimulator(pipeline, options = {}) {
  return runScript(pipeline, buildSimulatedScript(), { ...options, label: 'legacy' });
}

function runBattleSimulator(pipeline, options = {}) {
  return runScript(pipeline, buildBattleSimulatedScript(), { ...options, label: 'battle' });
}

module.exports = {
  buildSimulatedEvents, buildSimulatedScript, runSimulator,
  buildBattleSimulatedEvents, buildBattleSimulatedScript, runBattleSimulator,
};

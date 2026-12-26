'use strict';
// TROLL WARS balancing simulation harness (headless, deterministic seed).
//
// Drives the REAL bridge MatchEngine (bridge/src/match.js) with a virtual
// clock and agent profiles that vary in challenge skill, counter speed,
// activity, popularity, gifting (incl. tier-4 whale spam), passivity,
// spam, and late joining. Audience voters/gifters are simulated too.
// Nothing here reimplements scoring: every number comes out of the engine
// leaderboard, so config/*.json tuning is measured, not guessed.
//
// Usage:
//   node tools/balance-sim.js [--matches 2000] [--seed 42]
//                             [--scenario all|mixed|paired-gift|whale|
//                               vote-farm|small-lobby|late-join]
//                             [--json out.json]
// Exported runSimulation() is reused by tests/balance-sim.test.js.
const { MatchEngine } = require('../bridge/src/match');
const { loadConfig } = require('../bridge/src/config');
const { questionsForRound } = require('../bridge/src/challenge');

// --- deterministic RNG -------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const expovariate = (rng, mean) => -mean * Math.log(1 - rng());
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// --- agent profiles ----------------------------------------------------------
// knowProb: P(knows a TEBAK KATA answer); reactMean: mean seconds to type it.
// counterProb/counterMean: P(attempts COUNTER) and mean delay (window 5s).
// trollEvery: mean seconds between TROLL attempts in battle phases.
// popularity: audience vote weight. giftTier/giftEvery: gift attempt cadence
// (engine cooldowns still apply). revengeProb, voteProb, joinAt (match sec).
const PROFILES = {
  skilled:  { knowProb: 0.8, reactMean: 1.0, counterProb: 0.95, counterMean: 1.2, trollEvery: 9,  popularity: 1.0, revengeProb: 0.95, voteProb: 0.8 },
  active:   { knowProb: 0.55, reactMean: 1.8, counterProb: 0.85, counterMean: 2.0, trollEvery: 9,  popularity: 1.0, revengeProb: 0.9, voteProb: 0.8 },
  casual:   { knowProb: 0.4, reactMean: 2.6, counterProb: 0.6, counterMean: 3.2, trollEvery: 20, popularity: 1.0, revengeProb: 0.6, voteProb: 0.5 },
  popular:  { knowProb: 0.4, reactMean: 2.6, counterProb: 0.6, counterMean: 3.2, trollEvery: 20, popularity: 4.0, revengeProb: 0.6, voteProb: 0.5 },
  passive:  { knowProb: 0.25, reactMean: 3.5, counterProb: 0.25, counterMean: 4.0, trollEvery: 999, popularity: 0.7, revengeProb: 0.2, voteProb: 0.2 },
  spammer:  { knowProb: 0.35, reactMean: 1.5, counterProb: 0.7, counterMean: 2.5, trollEvery: 1, popularity: 0.8, revengeProb: 0.9, voteProb: 0.9, guessSpam: true },
  gifter2:  { knowProb: 0.55, reactMean: 1.8, counterProb: 0.85, counterMean: 2.0, trollEvery: 20, popularity: 1.0, revengeProb: 0.9, voteProb: 0.8, giftTier: 2, giftEvery: 10.5 },
  whale4:   { knowProb: 0.55, reactMean: 1.8, counterProb: 0.85, counterMean: 2.0, trollEvery: 20, popularity: 1.0, revengeProb: 0.9, voteProb: 0.8, giftTier: 4, giftEvery: 46 },
  whale1:   { knowProb: 0.55, reactMean: 1.8, counterProb: 0.85, counterMean: 2.0, trollEvery: 20, popularity: 1.0, revengeProb: 0.9, voteProb: 0.8, giftTier: 1, giftEvery: 5.5 },
  // Whale who barely plays: money instead of activity/skill.
  whaleLazy:{ knowProb: 0.3, reactMean: 3.2, counterProb: 0.4, counterMean: 3.6, trollEvery: 60, popularity: 1.0, revengeProb: 0.4, voteProb: 0.3, giftTier: 4, giftEvery: 46, giftTier2: 1, giftEvery2: 5.5 },
  late:     { knowProb: 0.55, reactMean: 1.8, counterProb: 0.85, counterMean: 2.0, trollEvery: 9, popularity: 1.0, revengeProb: 0.9, voteProb: 0.8, joinAt: 27 },
};
const MIXED_POPULATION = [
  ['skilled', 0.14], ['active', 0.24], ['casual', 0.26], ['popular', 0.08],
  ['passive', 0.12], ['spammer', 0.05], ['gifter2', 0.05], ['whale4', 0.02],
  ['whale1', 0.02], ['late', 0.02],
];
function drawProfile(rng) {
  let r = rng();
  for (const [name, w] of MIXED_POPULATION) { if (r < w) return name; r -= w; }
  return 'casual';
}

// --- one match ---------------------------------------------------------------
// agents: [{id, username, team, profile, tag}] join order = array order
// (slot/rival pairing follows join order, so focals go first).
// audience: {voters, voteWindow:[from,to], altFarm:{targetId,count,at,similar}}
function runMatch({ rng, config, agents, audience = {}, round = 1 }) {
  let virtualMs = 1_000_000;
  const events = []; // {at (match sec), fn} sorted insertion
  const schedule = (at, fn) => {
    let i = events.length;
    while (i > 0 && events[i - 1].at > at) i -= 1;
    events.splice(i, 0, { at, fn });
  };
  const byId = new Map(agents.map((a) => [a.id, a]));
  const giftsSent = new Map(agents.map((a) => [a.id, 0]));
  let leaderAfterMatch = null;
  let boardAfterMatch = null;

  const engine = new MatchEngine({
    emit: (priority, type, payload) => {
      // Schedule counter attempts for pranked agents (personal rivalry loop).
      const targets = type === 'PRANK_TRIGGER' || type === 'REVENGE_TRIGGER'
        ? [payload.target_user_id]
        : type === 'GIFT_EFFECT' && payload.counter_window_seconds
          ? payload.target_user_ids : [];
      for (const targetId of targets) {
        const agent = byId.get(targetId);
        if (!agent) continue;
        const p = PROFILES[agent.profile];
        if (rng() < p.counterProb) {
          const delay = 0.4 + expovariate(rng, p.counterMean);
          schedule(nowSec() + delay, () => engine.counter(user(agent)));
        }
      }
    },
    speed: 1,
    now: () => virtualMs,
    autoAdvance: false,
    rng,
    config,
  });
  const user = (a) => ({ id: a.id, username: a.username });
  const nowSec = () => (virtualMs - 1_000_000) / 1000;
  const setClock = (sec) => { virtualMs = 1_000_000 + Math.round(sec * 1000); };

  // Phase boundaries (canonical durations from config).
  const d = config.phaseDurations;
  const tJoin = d.CHALLENGE;
  const tBattle = tJoin + d.JOIN;
  const tRevenge = tBattle + d.MATCH;
  const tChaos = tRevenge + d.REVENGE;
  const tResult = tChaos + d.FINAL_CHAOS;
  const battleEnd = tResult;

  // NOTE: engine.start() always begins round 1; the question set rotation
  // does not affect balance, so the sim always plays round-1 questions.
  engine.start(); // CHALLENGE at t=0

  // Joins (explicit team, staggered; late profile joins at end of JOIN).
  agents.forEach((agent, i) => {
    const p = PROFILES[agent.profile];
    const at = p.joinAt !== undefined ? p.joinAt : 0.2 + i * 0.15;
    schedule(at, () => engine.join(user(agent), agent.team));
  });

  // Challenge answers: know-or-not per question, reaction delay in window.
  const questions = questionsForRound(1, config.challenge.questionsPerRound,
    config.challenge.bank);
  const windowSec = d.CHALLENGE / questions.length;
  agents.forEach((agent) => {
    const p = PROFILES[agent.profile];
    if (p.joinAt !== undefined && p.joinAt >= tJoin) return; // misses challenge
    questions.forEach((q, qi) => {
      if (rng() < p.knowProb) {
        const delay = clamp(0.4 + expovariate(rng, p.reactMean), 0.4, windowSec - 0.1);
        schedule(qi * windowSec + delay,
          () => engine.challengeAnswer(user(agent), q.word));
      } else if (p.guessSpam) {
        for (let g = 0; g < 3; g += 1) {
          schedule(qi * windowSec + 0.5 + g * 1.6,
            () => engine.challengeAnswer(user(agent), 'XXXX'));
        }
      }
    });
  });

  // Battle behaviour: troll cadence, gifts, revenge, player votes.
  agents.forEach((agent) => {
    const p = PROFILES[agent.profile];
    let t = tBattle + expovariate(rng, Math.min(p.trollEvery, 30));
    while (t < battleEnd) {
      const at = t;
      schedule(at, () => engine.troll(user(agent)));
      t += p.trollEvery >= 999 ? 999 : Math.max(0.8, expovariate(rng, p.trollEvery));
    }
    const giftPlans = [];
    if (p.giftTier) giftPlans.push([p.giftTier, p.giftEvery]);
    if (p.giftTier2) giftPlans.push([p.giftTier2, p.giftEvery2]);
    for (const [tier, every] of giftPlans) {
      for (let gt = tBattle + 1; gt < battleEnd; gt += every) {
        const at = gt;
        schedule(at, () => {
          if (engine.gift(user(agent), { tier })) {
            giftsSent.set(agent.id, giftsSent.get(agent.id) + 1);
          }
        });
      }
    }
    if (rng() < p.revengeProb) {
      schedule(tRevenge + 1 + rng() * (d.REVENGE - 3),
        () => engine.revenge(user(agent)));
    }
    if (rng() < p.voteProb) {
      const teammates = agents.filter((a) => a.team === agent.team && a.id !== agent.id);
      if (teammates.length) {
        const target = teammates[Math.floor(rng() * teammates.length)];
        schedule(tBattle + 5 + rng() * 60,
          () => engine.vote(user(agent), target.username));
      }
    }
  });

  // Audience voters: popularity-weighted, spread over the vote window.
  const voters = audience.voters ?? 60;
  const [voteFrom, voteTo] = audience.voteWindow || [tBattle + 5, tChaos + 10];
  const weights = agents.map((a) => Math.pow(PROFILES[a.profile].popularity, 1.5));
  const weightSum = weights.reduce((s, w) => s + w, 0);
  for (let v = 0; v < voters; v += 1) {
    let r = rng() * weightSum;
    let target = agents[agents.length - 1];
    for (let i = 0; i < agents.length; i += 1) {
      r -= weights[i];
      if (r <= 0) { target = agents[i]; break; }
    }
    const at = voteFrom + rng() * (voteTo - voteFrom);
    const voter = { id: `viewer${v}`, username: `viewer${v}` };
    schedule(at, () => engine.vote(voter, target.username));
    if (rng() < 0.1) { // revote to a random other player later
      const other = agents[Math.floor(rng() * agents.length)];
      schedule(Math.min(at + 20 + rng() * 30, tResult - 1),
        () => engine.vote(voter, other.username));
    }
  }
  // Alt-account vote farm: burst of similar names for one target.
  if (audience.altFarm) {
    const { targetUsername, count, at, similar = true } = audience.altFarm;
    for (let i = 0; i < count; i += 1) {
      const name = similar ? `besti${100 + i}` : `fan${Math.floor(rng() * 1e6)}x${i}`;
      schedule(at + i * 0.1, () => engine.vote({ id: `alt${i}`, username: name }, targetUsername));
    }
  }
  // Legit fan surge: distinct names, paced over a minute.
  if (audience.legitSurge) {
    const { targetUsername, count, at } = audience.legitSurge;
    for (let i = 0; i < count; i += 1) {
      const name = `penggemar${['ani', 'budi', 'citra', 'dodi', 'eka', 'fajar', 'gita', 'hadi'][i % 8]}${i}`;
      schedule(at + i * 3, () => engine.vote({ id: `fan${i}`, username: name }, targetUsername));
    }
  }
  // Audience likes -> Community Chaos roughly once per match.
  const likeTotal = audience.likes ?? 650;
  for (let lt = tBattle + 10; lt < battleEnd; lt += 15) {
    schedule(lt, () => engine.addLikes(Math.round(likeTotal / 6)));
  }
  // Audience trolls (undirected, random target) — chat TROLL from viewers.
  const audienceTrolls = audience.trolls ?? 12;
  for (let i = 0; i < audienceTrolls; i += 1) {
    const at = tBattle + rng() * (battleEnd - tBattle);
    const viewer = { id: `trollviewer${i}`, username: `trollviewer${i}` };
    schedule(at, () => engine.troll(viewer));
  }

  // Phase transitions as scheduled events (leader snapshot at MATCH end).
  schedule(tJoin, () => engine.advancePhase()); // JOIN
  schedule(tBattle, () => engine.advancePhase()); // MATCH
  schedule(tRevenge, () => {
    boardAfterMatch = engine.leaderboard();
    leaderAfterMatch = boardAfterMatch[0]?.user_id || null;
    engine.advancePhase(); // REVENGE
  });
  schedule(tChaos, () => engine.advancePhase()); // FINAL_CHAOS
  schedule(tResult, () => engine.advancePhase()); // RESULT

  while (events.length) {
    const ev = events.shift();
    setClock(ev.at);
    ev.fn();
  }

  const board = engine.leaderboard();
  const rankAfterMatch = new Map((boardAfterMatch || []).map((e) => [e.user_id, e.rank]));
  const records = board.map((entry) => {
    const agent = byId.get(entry.user_id);
    return {
      id: entry.user_id, username: entry.username, team: entry.team,
      profile: agent.profile, tag: agent.tag || agent.profile,
      rank: entry.rank, win: entry.rank === 1, total: entry.total,
      components: entry.components, votes: entry.votes,
      challengePoints: entry.challenge_points,
      counterSuccess: entry.counter_success,
      counterOpportunities: entry.counter_opportunities,
      activityPoints: entry.activity_points,
      giftsSent: giftsSent.get(entry.user_id) || 0,
      rankAfterMatch: rankAfterMatch.get(entry.user_id) || null,
    };
  });
  return {
    records,
    winnerId: board[0]?.user_id || null,
    winningTeam: engine.lastResult?.winning_team || null,
    leaderAfterMatch,
  };
}

// --- scenarios ---------------------------------------------------------------
function lobby(rng, redProfiles, blueProfiles, tags = {}) {
  const agents = [];
  const maxLen = Math.max(redProfiles.length, blueProfiles.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (redProfiles[i]) agents.push({
      id: `r${i}`, username: `Red${i}`, team: 'RED',
      profile: redProfiles[i], tag: tags[`r${i}`] || redProfiles[i],
    });
    if (blueProfiles[i]) agents.push({
      id: `b${i}`, username: `Blue${i}`, team: 'BLUE',
      profile: blueProfiles[i], tag: tags[`b${i}`] || blueProfiles[i],
    });
  }
  return agents;
}

const SCENARIOS = {
  // Realistic mixed lobby, 6v6, profiles drawn from population mix.
  mixed(rng) {
    const red = Array.from({ length: 6 }, () => drawProfile(rng));
    const blue = Array.from({ length: 6 }, () => drawProfile(rng));
    return { agents: lobby(rng, red, blue), audience: { voters: 60 } };
  },
  // Equal-skill twins, one gifts (tier by variant), other 10 identical.
  // Gifter team alternates per match to cancel team bias.
  'paired-gift'(rng, matchIndex, variant = 'gifter2') {
    const fill = Array(5).fill('active');
    const gifterRed = matchIndex % 2 === 0;
    const agents = lobby(rng,
      [gifterRed ? variant : 'active', ...fill],
      [gifterRed ? 'active' : variant, ...fill],
      gifterRed ? { r0: 'gifter', b0: 'twin' } : { b0: 'gifter', r0: 'twin' });
    // Twin must be the gifter profile minus gifts: 'active' has trollEvery 9
    // vs gifter trollEvery 20 — compensate by tagging twin profile equal via
    // a cloned profile name handled below.
    return { agents, audience: { voters: 60 }, equalize: ['gifter', 'twin'] };
  },
  // Lazy whale (money, low activity) vs active free twin, equal popularity.
  whale(rng, matchIndex) {
    const fill = Array(5).fill('casual');
    const whaleRed = matchIndex % 2 === 0;
    const agents = lobby(rng,
      [whaleRed ? 'whaleLazy' : 'active', ...fill],
      [whaleRed ? 'active' : 'whaleLazy', ...fill],
      whaleRed ? { r0: 'whale', b0: 'activeFree' } : { b0: 'whale', r0: 'activeFree' });
    return { agents, audience: { voters: 60 } };
  },
  // Vote farming: low-popularity focal + alt burst vs popular twin +
  // legit paced surge of the same size. Fillers casual.
  'vote-farm'(rng, matchIndex) {
    const fill = Array(5).fill('casual');
    const farmRed = matchIndex % 2 === 0;
    const agents = lobby(rng,
      [farmRed ? 'casual' : 'popular', ...fill],
      [farmRed ? 'popular' : 'casual', ...fill],
      farmRed ? { r0: 'farmer', b0: 'legitPopular' } : { b0: 'farmer', r0: 'legitPopular' });
    const farmer = agents.find((a) => a.tag === 'farmer');
    const legit = agents.find((a) => a.tag === 'legitPopular');
    return {
      agents,
      audience: {
        voters: 40,
        altFarm: { targetUsername: farmer.username, count: 20, at: 80 },
        legitSurge: { targetUsername: legit.username, count: 20, at: 40 },
      },
    };
  },
  // Small lobby 2v2, few voters: denominator / variance effects.
  'small-lobby'(rng) {
    const agents = lobby(rng,
      [drawProfile(rng), drawProfile(rng)],
      [drawProfile(rng), drawProfile(rng)]);
    return { agents, audience: { voters: 6, trolls: 4, likes: 200 } };
  },
  // Late joiner twin vs on-time twin, equal everything else.
  'late-join'(rng, matchIndex) {
    const fill = Array(5).fill('active');
    const lateRed = matchIndex % 2 === 0;
    const agents = lobby(rng,
      [lateRed ? 'late' : 'active', ...fill],
      [lateRed ? 'active' : 'late', ...fill],
      lateRed ? { r0: 'late', b0: 'onTime' } : { b0: 'late', r0: 'onTime' });
    return { agents, audience: { voters: 60 } };
  },
};

// For paired-gift fairness the twin must play exactly like the gifter minus
// gifts. Register giftless clones of gifter profiles.
for (const name of ['gifter2', 'whale4', 'whale1']) {
  const clone = { ...PROFILES[name] };
  delete clone.giftTier; delete clone.giftEvery;
  PROFILES[`${name}Twin`] = clone;
}

// --- stats helpers -----------------------------------------------------------
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
const sd = (xs) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
function pearson(xs, ys) {
  const mx = mean(xs); const my = mean(ys);
  let num = 0; let dx = 0; let dy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2;
  }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}
const pct = (x) => Math.round(x * 1000) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

function summarize(matches) {
  const records = matches.flatMap((m) => m.records);
  const byTag = {};
  for (const rec of records) {
    (byTag[rec.tag] ||= []).push(rec);
  }
  const tagStats = {};
  for (const [tag, recs] of Object.entries(byTag)) {
    tagStats[tag] = {
      n: recs.length,
      winRatePct: pct(mean(recs.map((r) => (r.win ? 1 : 0)))),
      meanTotal: r2(mean(recs.map((r) => r.total))),
      meanRank: r2(mean(recs.map((r) => r.rank))),
      meanGifts: r2(mean(recs.map((r) => r.giftsSent))),
    };
  }
  const components = {};
  for (const comp of ['challenge', 'voting', 'counter', 'activity']) {
    const vals = records.map((r) => r.components[comp]);
    components[comp] = {
      mean: r2(mean(vals)), sd: r2(sd(vals)),
      corrWithTotal: r2(pearson(vals, records.map((r) => r.total))),
      corrWithWin: r2(pearson(vals, records.map((r) => (r.win ? 1 : 0)))),
      // Share of winners who were strictly #1 in this component.
      winnerWasTopPct: pct(mean(matches.map((m) => {
        const winner = m.records.find((r) => r.win);
        const top = Math.max(...m.records.map((r) => r.components[comp]));
        return winner.components[comp] >= top - 1e-9 ? 1 : 0;
      }))),
    };
  }
  const leaderHeld = mean(matches.map((m) => (m.leaderAfterMatch === m.winnerId ? 1 : 0)));
  const comeback = mean(matches.map((m) => {
    const winner = m.records.find((r) => r.win);
    return winner.rankAfterMatch > m.records.length / 2 ? 1 : 0;
  }));
  const redWins = mean(matches.map((m) => (m.winningTeam === 'RED' ? 1 : 0)));
  const margins = matches.map((m) => {
    const sorted = [...m.records].sort((a, b) => b.total - a.total);
    return sorted[0].total - (sorted[1]?.total ?? 0);
  });
  return {
    matches: matches.length,
    playersPerMatch: records.length / matches.length,
    tagStats,
    components,
    giftCorrWithWin: r2(pearson(
      records.map((r) => r.giftsSent), records.map((r) => (r.win ? 1 : 0)))),
    giftCorrWithTotal: r2(pearson(
      records.map((r) => r.giftsSent), records.map((r) => r.total))),
    leaderAfterMatchHeldPct: pct(leaderHeld),
    comebackFromBottomHalfPct: pct(comeback),
    redTeamWinPct: pct(redWins),
    meanWinMargin: r2(mean(margins)),
    meanTotal: r2(mean(records.map((r) => r.total))),
  };
}

// Head-to-head for paired scenarios: tag A vs tag B in the same match.
function headToHead(matches, tagA, tagB) {
  let aWins = 0; let bWins = 0; let diffs = [];
  for (const m of matches) {
    const a = m.records.find((r) => r.tag === tagA);
    const b = m.records.find((r) => r.tag === tagB);
    if (!a || !b) continue;
    if (a.total > b.total) aWins += 1; else if (b.total > a.total) bWins += 1;
    diffs.push(a.total - b.total);
  }
  const n = aWins + bWins;
  return {
    [`${tagA}Beats${tagB}Pct`]: n ? pct(aWins / n) : null,
    meanTotalDiff: r2(mean(diffs)),
    n,
  };
}

function runScenario(name, { matches = 2000, seed = 42, config, variant } = {}) {
  const rng = mulberry32(seed);
  const results = [];
  for (let i = 0; i < matches; i += 1) {
    const setup = SCENARIOS[name](rng, i, variant);
    if (setup.equalize && variant) {
      // Swap twin to the giftless clone of the gifter profile.
      for (const agent of setup.agents) {
        if (agent.tag === 'twin') agent.profile = `${variant}Twin`;
      }
    }
    results.push(runMatch({
      rng, config, agents: setup.agents, audience: setup.audience,
    }));
  }
  return results;
}

function runSimulation({ matches = 2000, seed = 42, config } = {}) {
  const cfg = config || loadConfig({});
  const out = { seed, matchesPerScenario: matches, scenarios: {} };
  const mixed = runScenario('mixed', { matches, seed, config: cfg });
  out.scenarios.mixed = summarize(mixed);
  for (const variant of ['gifter2', 'whale4', 'whale1']) {
    const res = runScenario('paired-gift', { matches, seed: seed + 1, config: cfg, variant });
    out.scenarios[`paired-${variant}`] = {
      ...summarize(res), headToHead: headToHead(res, 'gifter', 'twin'),
    };
  }
  const whale = runScenario('whale', { matches, seed: seed + 2, config: cfg });
  out.scenarios.whale = { ...summarize(whale), headToHead: headToHead(whale, 'whale', 'activeFree') };
  const farm = runScenario('vote-farm', { matches, seed: seed + 3, config: cfg });
  out.scenarios['vote-farm'] = {
    ...summarize(farm), headToHead: headToHead(farm, 'farmer', 'legitPopular'),
  };
  const small = runScenario('small-lobby', { matches, seed: seed + 4, config: cfg });
  out.scenarios['small-lobby'] = summarize(small);
  const late = runScenario('late-join', { matches, seed: seed + 5, config: cfg });
  out.scenarios['late-join'] = { ...summarize(late), headToHead: headToHead(late, 'late', 'onTime') };
  return out;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = (flag, fallback) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const matches = Number(get('--matches', 2000));
  const seed = Number(get('--seed', 42));
  const started = Date.now();
  const result = runSimulation({ matches, seed });
  result.elapsedSeconds = r2((Date.now() - started) / 1000);
  const jsonOut = get('--json', null);
  if (jsonOut) require('fs').writeFileSync(jsonOut, JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
}

module.exports = { runSimulation, runScenario, runMatch, PROFILES, mulberry32 };

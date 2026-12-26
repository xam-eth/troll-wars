'use strict';
// Config loader: config/*.json are the REAL source of tunable values
// (phase durations, cooldowns, score weights, like meter, max players,
// gift tier mapping, prank durations, queue limits, challenge settings).
// Canonical constants (docs/CANONICAL-CONSTANTS.md) are the fallback for
// every value: a missing/corrupt/invalid file or field logs a warning and
// falls back per-field — the bridge never crashes on bad config.
// Gift mappings stay safe: only entries with enabled:true AND a real
// gift_id (not UNVERIFIED_GIFT_ID) are exposed; placeholders never fire.
const fs = require('fs');
const path = require('path');
const C = require('./constants');
const { CHALLENGE_BANK } = require('./challenge');

const DEFAULT_CONFIG_DIR = path.join(__dirname, '..', '..', 'config');

function canonicalConfig() {
  return {
    phaseDurations: { ...C.PHASE_DURATIONS_SECONDS },
    scoreWeights: { ...C.SCORE_WEIGHTS },
    maxPlayers: C.MAX_PLAYERS,
    maxPerTeam: C.MAX_PER_TEAM,
    cooldowns: {
      join: C.JOIN_COOLDOWN_SECONDS,
      prank: C.PRANK_COOLDOWN_SECONDS,
      counterWindow: C.COUNTER_WINDOW_SECONDS,
      giftTier: { ...C.GIFT_TIER_COOLDOWN_SECONDS },
      likeCooldown: C.LIKE_COOLDOWN_SECONDS,
    },
    likeTarget: C.LIKE_TARGET,
    giftTierDefaultPrank: { ...C.GIFT_TIER_DEFAULT_PRANK },
    giftMappings: [], // enabled+verified only; empty until fixture exists
    prankDurations: {},
    pranks: [...C.PRANKS],
    queue: { maxSize: C.QUEUE_MAX, ttlMs: C.QUEUE_TTL_MS },
    maxActiveEffects: 12,
    challenge: {
      questionsPerRound: 3,
      wrongAnswerCooldownSeconds: 2,
      bank: CHALLENGE_BANK,
    },
    sources: {}, // file -> 'loaded' | 'fallback'
  };
}

function positive(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function nonNegative(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function readJson(dir, file, logger, sources) {
  try {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('not a JSON object');
    sources[file] = 'loaded';
    return parsed;
  } catch (err) {
    sources[file] = 'fallback';
    logger?.warn('config_fallback', {
      file, dir, reason: String(err && err.message),
      note: 'memakai konstanta kanonis untuk file ini',
    });
    return null;
  }
}

function loadConfig({ dir = DEFAULT_CONFIG_DIR, logger } = {}) {
  const cfg = canonicalConfig();
  const warn = (field, value) => logger?.warn('config_value_fallback', { field, value: value ?? null });

  const rules = readJson(dir, 'game_rules.json', logger, cfg.sources);
  if (rules) {
    if (Array.isArray(rules.phases)) {
      for (const phase of rules.phases) {
        const state = phase && (phase.state || phase.id);
        if (state && cfg.phaseDurations[state] !== undefined) {
          const dur = positive(phase.duration_seconds, null);
          if (dur) cfg.phaseDurations[state] = dur; else warn(`phases.${state}`, phase.duration_seconds);
        }
      }
    }
    const w = rules.scoring_weights_percent;
    if (w && typeof w === 'object') {
      const weights = {
        challenge: nonNegative(w.challenge, null),
        voting: nonNegative(w.voting, null),
        counter: nonNegative(w.counter, null),
        activity: nonNegative(w.activity, null),
      };
      const sum = Object.values(weights).reduce((a, b) => a + (b || 0), 0);
      if (Object.values(weights).every((v) => v !== null) && sum > 0) {
        // Normalize to fractions; gift weight is forced 0 no matter what.
        for (const k of Object.keys(weights)) cfg.scoreWeights[k] = weights[k] / sum;
        if (Number(w.gift) > 0) warn('scoring_weights_percent.gift (dipaksa 0)', w.gift);
      } else warn('scoring_weights_percent', w);
    }
    if (rules.players) {
      cfg.maxPlayers = Math.floor(positive(rules.players.max_active_players, cfg.maxPlayers));
      cfg.maxPerTeam = Math.floor(positive(rules.players.max_players_per_team, cfg.maxPerTeam));
    }
    if (rules.like_meter) {
      cfg.likeTarget = Math.floor(positive(rules.like_meter.likes_to_trigger, cfg.likeTarget));
      cfg.cooldowns.likeCooldown = nonNegative(rules.like_meter.cooldown_seconds, cfg.cooldowns.likeCooldown);
    }
    if (rules.challenge && typeof rules.challenge === 'object') {
      cfg.challenge.questionsPerRound = Math.min(6, Math.max(1,
        Math.floor(positive(rules.challenge.questions_per_round, cfg.challenge.questionsPerRound))));
      cfg.challenge.wrongAnswerCooldownSeconds = nonNegative(
        rules.challenge.wrong_answer_cooldown_seconds, cfg.challenge.wrongAnswerCooldownSeconds);
      if (Array.isArray(rules.challenge.word_bank) && rules.challenge.word_bank.length) {
        cfg.challenge.bank = rules.challenge.word_bank;
      }
    }
  }

  const cooldowns = readJson(dir, 'cooldowns.json', logger, cfg.sources);
  if (cooldowns) {
    cfg.cooldowns.join = nonNegative(cooldowns.join_cooldown_seconds_per_player, cfg.cooldowns.join);
    cfg.cooldowns.prank = nonNegative(cooldowns.prank_cooldown_seconds_per_sender, cfg.cooldowns.prank);
    cfg.cooldowns.counterWindow = positive(cooldowns.counter_window_seconds, cfg.cooldowns.counterWindow);
    const tiers = cooldowns.gift_tier_cooldown_seconds || {};
    for (let t = 1; t <= 4; t += 1) {
      cfg.cooldowns.giftTier[t] = nonNegative(tiers[`tier_${t}`] ?? tiers[t], cfg.cooldowns.giftTier[t]);
    }
    if (cooldowns.like_meter) {
      cfg.likeTarget = Math.floor(positive(cooldowns.like_meter.likes_to_trigger, cfg.likeTarget));
      cfg.cooldowns.likeCooldown = nonNegative(cooldowns.like_meter.cooldown_seconds, cfg.cooldowns.likeCooldown);
    }
  }

  const teams = readJson(dir, 'teams.json', logger, cfg.sources);
  if (teams) {
    cfg.maxPlayers = Math.floor(positive(teams.max_active_players, cfg.maxPlayers));
    if (Array.isArray(teams.teams)) {
      const caps = teams.teams.map((t) => positive(t && t.capacity, null)).filter(Boolean);
      if (caps.length) cfg.maxPerTeam = Math.floor(Math.min(...caps));
    }
  }
  // Sanity: per-team cap can never exceed total, total at least 2.
  cfg.maxPlayers = Math.max(2, cfg.maxPlayers);
  cfg.maxPerTeam = Math.max(1, Math.min(cfg.maxPerTeam, cfg.maxPlayers));

  const pranks = readJson(dir, 'pranks.json', logger, cfg.sources);
  if (pranks) {
    cfg.maxActiveEffects = Math.floor(positive(pranks.max_active_effects, cfg.maxActiveEffects));
    if (Array.isArray(pranks.pranks)) {
      const known = [];
      for (const p of pranks.pranks) {
        if (p && C.PRANKS.includes(p.id)) {
          known.push(p.id);
          cfg.prankDurations[p.id] = positive(p.duration_seconds, 6);
        } else if (p) warn('pranks.id (tidak dikenal, diabaikan)', p.id);
      }
      if (known.length) cfg.pranks = known;
    }
    if (pranks.sender_cooldown_seconds !== undefined) {
      cfg.cooldowns.prank = nonNegative(pranks.sender_cooldown_seconds, cfg.cooldowns.prank);
    }
  }

  const gifts = readJson(dir, 'gifts.json', logger, cfg.sources);
  if (gifts) {
    if (Array.isArray(gifts.tiers)) {
      for (const tier of gifts.tiers) {
        if (tier && tier.tier >= 1 && tier.tier <= 4) {
          cfg.cooldowns.giftTier[tier.tier] = nonNegative(
            tier.cooldown_seconds, cfg.cooldowns.giftTier[tier.tier]);
        }
      }
    }
    if (Array.isArray(gifts.gifts)) {
      for (const g of gifts.gifts) {
        if (!g || g.tier < 1 || g.tier > 4) continue;
        if (g.prank_id && C.PRANKS.includes(g.prank_id)) {
          cfg.giftTierDefaultPrank[g.tier] = g.prank_id;
        }
        // Placeholder safety: disabled or UNVERIFIED mappings never fire.
        if (g.enabled === true && typeof g.gift_id === 'string' &&
            g.gift_id && g.gift_id !== 'UNVERIFIED_GIFT_ID') {
          cfg.giftMappings.push({
            gift_id: g.gift_id, tier: g.tier,
            prank_id: C.PRANKS.includes(g.prank_id) ? g.prank_id : null,
          });
        }
      }
    }
  }

  const performance = readJson(dir, 'performance.json', logger, cfg.sources);
  if (performance) {
    if (performance.queue) {
      cfg.queue.maxSize = Math.floor(positive(performance.queue.max_events, cfg.queue.maxSize));
      cfg.queue.ttlMs = positive(performance.queue.ttl_seconds, cfg.queue.ttlMs / 1000) * 1000;
    }
    if (performance.targets) {
      cfg.maxActiveEffects = Math.floor(positive(
        performance.targets.max_active_effects, cfg.maxActiveEffects));
    }
  }

  logger?.info('config_loaded', {
    dir, sources: cfg.sources,
    phase_durations: cfg.phaseDurations, max_players: cfg.maxPlayers,
    like_target: cfg.likeTarget, gift_mappings_enabled: cfg.giftMappings.length,
  });
  return cfg;
}

module.exports = { loadConfig, canonicalConfig, DEFAULT_CONFIG_DIR };

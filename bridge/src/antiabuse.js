'use strict';
// Anti-abuse guards (docs/22): soft mitigations only — legitimate play is
// never hard-blocked, abuse is made progressively worthless.
//
// Honest limits (also in BALANCING-REPORT.md / docs/22): multi-account
// farming cannot be prevented perfectly from chat events alone. Identity
// here is whatever id the source provides (TikFinity field names are still
// UNVERIFIED until Phase 0 fixtures exist), so a determined farmer with
// many aged accounts voting slowly with distinct names is indistinguishable
// from real fans. What these guards do: burst/similar-name farming loses
// most of its value, spam cannot flood the queue or the screen, one victim
// cannot be prank-stacked without a shield break, gift replay/chain
// ultimates are capped, and toxic/impersonating names never reach the
// broadcast as-is. All thresholds live in config/anti_abuse.json.

const DEFAULT_ANTI_ABUSE = {
  vote: {
    burstWindowSeconds: 5, // votes for one target inside this window = burst
    burstFreeVotes: 5, // first N burst votes keep full weight
    burstDecayPerVote: 0.45, // weight = 1 / (1 + excess * decay)
    minWeight: 0.15,
    capWindowSeconds: 10,
    effectiveCapPerWindow: 12, // max effective votes one target gains / window
    similarNameWindowSeconds: 30,
    similarNameMinCluster: 3, // same name-base voters for one target
    similarNameWeightFactor: 0.5, // extra multiplier once cluster forms
  },
  join: {
    burstCapacity: 24, // arena-sized burst passes instantly
    refillPerSecond: 2, // beyond that, joins queue for next round
    similarNameActiveCap: 12, // same name-base actives; excess queues
  },
  chat: {
    perUserCapacity: 6,
    perUserRefillPerSecond: 1,
    globalCapacity: 120,
    globalRefillPerSecond: 40,
    coalesceWindowSeconds: 1, // identical repeat command from same user
  },
  prankShield: {
    maxHitsInWindow: 3,
    windowSeconds: 10,
    shieldSeconds: 8,
    diminishedDurationFactor: 0.4, // shielded hits: visual only, shorter
  },
  counterOpportunity: {
    // One sender can create at most N counter opportunities on the same
    // target per match: stops whale spam diluting (or farming) the
    // target's counter ratio. Revenge is exempt (1x per phase already).
    maxPerSenderTargetPerMatch: 4,
  },
  gift: {
    // Tier 1/2 gift pranks open a counter window for the victim. Turning
    // this off removes the indirect score channel entirely (victim still
    // gains revenge rights); balancing data in BALANCING-REPORT.md.
    counterableTier12: true,
    dedupWindowSeconds: 180, // same gift event_id replayed = ignored
    globalTierCooldownSeconds: { 3: 8, 4: 20 }, // arena-wide, anti chain-ultimate
  },
  notice: {
    repeatCooldownSeconds: 10, // same notice type to same user
    announcerSameTargetCooldownSeconds: 25, // client mock-line guard value
  },
  username: {
    maxDisplayLength: 24,
    hostNames: ['rekonstruksi', 'trollwars', 'host', 'admin', 'moderator'],
    // Screen-safety word list (config-editable). Substring match on the
    // normalized name; matched words are masked, player can still play.
    blockedWords: [
      'anjing', 'bangsat', 'kontol', 'memek', 'ngentot', 'jancok', 'asu',
      'bajingan', 'tolol', 'goblok', 'idiot', 'fuck', 'shit', 'bitch',
      'nigger', 'nigga', 'porn', 'bokep', 'judionline', 'slotgacor',
    ],
    impersonationSimilarity: 0.82, // levenshtein ratio vs host names
  },
};

// --- name helpers ------------------------------------------------------------
function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '') // zero-width + bidi controls
    .replace(/[^a-z0-9]/g, '');
}
// "besti123", "besti_124", "b3sti" -> base "besti" (digits/leet stripped).
function nameBase(name) {
  return normalizeName(name)
    .replace(/[0-9]/g, '')
    .replace(/x+$/g, '');
}
function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}
function similarity(a, b) {
  if (!a || !b) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

// Returns { display, flag } — flag: null | 'toxic_masked' |
// 'impersonation_suspect'. Display is what may reach the broadcast screen.
function sanitizeDisplayName(rawUsername, cfg = DEFAULT_ANTI_ABUSE.username) {
  let display = String(rawUsername || '')
    .replace(/[\u0000-\u001f\u007f]/g, '') // control chars
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '') // zero-width + bidi
    .replace(/\s+/g, ' ')
    .trim();
  if (!display) display = 'Player';
  if (display.length > cfg.maxDisplayLength) {
    display = `${display.slice(0, cfg.maxDisplayLength - 1)}…`;
  }
  const normalized = normalizeName(display);
  let flag = null;
  for (const word of cfg.blockedWords || []) {
    const w = normalizeName(word);
    if (w && normalized.includes(w)) {
      // Mask the matched span in the display string (case-insensitive,
      // separator-tolerant enough for screen safety).
      const re = new RegExp(w.split('').join('[^a-z0-9]*'), 'gi');
      display = display.replace(re, (m) => '•'.repeat(Math.max(3, m.length)));
      flag = 'toxic_masked';
    }
  }
  if (!flag) {
    for (const host of cfg.hostNames || []) {
      const h = normalizeName(host);
      if (!h || normalized === h) continue;
      if (normalized.includes(h) ||
          similarity(normalized, h) >= cfg.impersonationSimilarity) {
        flag = 'impersonation_suspect';
        display = `${display} (fans)`; // visibly not the host
        break;
      }
    }
  }
  return { display, flag };
}

// --- token bucket --------------------------------------------------------------
class TokenBucket {
  constructor(capacity, refillPerSecond) {
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.tokens = capacity;
    this.lastMs = null;
  }

  take(nowMs, cost = 1) {
    if (this.lastMs !== null && nowMs > this.lastMs) {
      this.tokens = Math.min(this.capacity,
        this.tokens + ((nowMs - this.lastMs) / 1000) * this.refillPerSecond);
    }
    this.lastMs = nowMs;
    if (this.tokens >= cost) { this.tokens -= cost; return true; }
    return false;
  }
}

// --- vote guard: burst decay + similar-name cluster + effective cap -----------
class VoteGuard {
  constructor(cfg = DEFAULT_ANTI_ABUSE.vote) {
    this.cfg = cfg;
    this.history = []; // {targetId, voterId, base, atMs, weight}
  }

  reset() { this.history = []; }

  // Weight for a new vote. Paced, distinct-name voting always weighs 1.
  weightFor({ voterId, username, targetId, nowMs }) {
    const cfg = this.cfg;
    const base = nameBase(username);
    const burstFrom = nowMs - cfg.burstWindowSeconds * 1000;
    const capFrom = nowMs - cfg.capWindowSeconds * 1000;
    const clusterFrom = nowMs - cfg.similarNameWindowSeconds * 1000;
    this.history = this.history.filter((h) => h.atMs >= clusterFrom);
    const forTarget = this.history.filter((h) => h.targetId === targetId);
    const burst = forTarget.filter((h) => h.atMs >= burstFrom).length + 1;
    let weight = 1;
    const excess = Math.max(0, burst - cfg.burstFreeVotes);
    if (excess > 0) weight = 1 / (1 + excess * cfg.burstDecayPerVote);
    if (base && base.length >= 3) { // short bases collide legitimately
      const cluster = forTarget.filter(
        (h) => h.atMs >= clusterFrom && h.base === base).length + 1;
      if (cluster >= cfg.similarNameMinCluster) {
        weight *= cfg.similarNameWeightFactor;
      }
    }
    weight = Math.max(cfg.minWeight, weight);
    const grantedInCapWindow = forTarget
      .filter((h) => h.atMs >= capFrom)
      .reduce((sum, h) => sum + h.weight, 0);
    if (grantedInCapWindow + weight > cfg.effectiveCapPerWindow) {
      weight = Math.max(0, cfg.effectiveCapPerWindow - grantedInCapWindow);
    }
    this.history.push({ targetId, voterId, base, atMs: nowMs, weight });
    return Math.round(weight * 1000) / 1000;
  }
}

// --- prank shield: consecutive-victim protection -------------------------------
class PrankShield {
  constructor(cfg = DEFAULT_ANTI_ABUSE.prankShield) {
    this.cfg = cfg;
    this.hits = new Map(); // targetId -> [atMs] full-effect hits
    this.shieldedUntil = new Map(); // targetId -> atMs
  }

  reset() { this.hits.clear(); this.shieldedUntil.clear(); }

  isShielded(targetId, nowMs) {
    return (this.shieldedUntil.get(targetId) || 0) > nowMs;
  }

  // Register a hit. Returns { shielded } — shielded hits are visual-only
  // (diminished duration, no counter opportunity, no revenge refresh).
  // Revenge always lands full (bypass) but still counts toward the window.
  registerHit(targetId, nowMs, { bypass = false } = {}) {
    if (!bypass && this.isShielded(targetId, nowMs)) return { shielded: true };
    const from = nowMs - this.cfg.windowSeconds * 1000;
    const recent = (this.hits.get(targetId) || []).filter((t) => t >= from);
    recent.push(nowMs);
    this.hits.set(targetId, recent);
    if (recent.length >= this.cfg.maxHitsInWindow) {
      this.shieldedUntil.set(targetId, nowMs + this.cfg.shieldSeconds * 1000);
      this.hits.set(targetId, []);
    }
    return { shielded: false };
  }
}

// --- gift guard: dedup + arena-wide tier cooldown ------------------------------
class GiftGuard {
  constructor(cfg = DEFAULT_ANTI_ABUSE.gift) {
    this.cfg = cfg;
    this.seenEventIds = new Map(); // eventId -> atMs
    this.lastGlobalTierAt = new Map(); // tier -> atMs
  }

  // Returns null when the gift may proceed, else a rejection reason.
  check({ eventId, tier, nowMs }) {
    if (eventId) {
      const seenAt = this.seenEventIds.get(eventId);
      if (seenAt !== undefined &&
          nowMs - seenAt < this.cfg.dedupWindowSeconds * 1000) {
        return 'duplicate_gift_event';
      }
    }
    const globalCooldown = (this.cfg.globalTierCooldownSeconds || {})[tier];
    if (globalCooldown) {
      const last = this.lastGlobalTierAt.get(tier);
      if (last !== undefined && nowMs - last < globalCooldown * 1000) {
        return 'global_tier_cooldown';
      }
    }
    return null;
  }

  record({ eventId, tier, nowMs }) {
    if (eventId) {
      this.seenEventIds.set(eventId, nowMs);
      if (this.seenEventIds.size > 5000) { // bound memory on long LIVE
        const cutoff = nowMs - this.cfg.dedupWindowSeconds * 1000;
        for (const [id, at] of this.seenEventIds) {
          if (at < cutoff) this.seenEventIds.delete(id);
        }
      }
    }
    if ((this.cfg.globalTierCooldownSeconds || {})[tier]) {
      this.lastGlobalTierAt.set(tier, nowMs);
    }
  }
}

// --- notice throttle: announcer/screen never nags the same person -------------
class NoticeThrottle {
  constructor(cfg = DEFAULT_ANTI_ABUSE.notice) {
    this.cfg = cfg;
    this.lastAt = new Map(); // `${notice}:${userId}` -> atMs
  }

  allow(notice, userId, nowMs) {
    if (!userId) return true;
    const key = `${notice}:${userId}`;
    const last = this.lastAt.get(key);
    if (last !== undefined &&
        nowMs - last < this.cfg.repeatCooldownSeconds * 1000) return false;
    this.lastAt.set(key, nowMs);
    return true;
  }
}

// --- chat rate limit + coalescing (pipeline level) ------------------------------
class ChatGuard {
  constructor(cfg = DEFAULT_ANTI_ABUSE.chat) {
    this.cfg = cfg;
    this.perUser = new Map(); // userId -> TokenBucket
    this.global = new TokenBucket(cfg.globalCapacity, cfg.globalRefillPerSecond);
    this.lastCommand = new Map(); // userId -> {key, atMs}
    this.stats = { allowed: 0, rateLimited: 0, coalesced: 0 };
  }

  // Returns true when the chat event may proceed to the engine.
  allow(userId, text, nowMs) {
    const key = String(text || '').trim().toUpperCase();
    const last = this.lastCommand.get(userId);
    if (last && last.key === key &&
        nowMs - last.atMs < this.cfg.coalesceWindowSeconds * 1000) {
      this.stats.coalesced += 1;
      return false; // identical repeat inside the window: coalesced
    }
    let bucket = this.perUser.get(userId);
    if (!bucket) {
      bucket = new TokenBucket(
        this.cfg.perUserCapacity, this.cfg.perUserRefillPerSecond);
      this.perUser.set(userId, bucket);
      if (this.perUser.size > 10000) { // bound memory; oldest dropped
        this.perUser.delete(this.perUser.keys().next().value);
      }
    }
    if (!bucket.take(nowMs) || !this.global.take(nowMs)) {
      this.stats.rateLimited += 1;
      return false;
    }
    this.lastCommand.set(userId, { key, atMs: nowMs });
    this.stats.allowed += 1;
    return true;
  }
}

// --- join guard: burst + similar-name arena cap ---------------------------------
class JoinGuard {
  constructor(cfg = DEFAULT_ANTI_ABUSE.join) {
    this.cfg = cfg;
    this.bucket = new TokenBucket(cfg.burstCapacity, cfg.refillPerSecond);
  }

  // activeBases: name-bases of currently active players.
  // Returns 'arena' or 'queue' (soft: excess joins wait for next round).
  decide({ username, nowMs, activeBases }) {
    const base = nameBase(username);
    if (base && base.length >= 3) {
      const sameBase = activeBases.filter((b) => b === base).length;
      if (sameBase >= this.cfg.similarNameActiveCap) return 'queue';
    }
    if (!this.bucket.take(nowMs)) return 'queue';
    return 'arena';
  }
}

module.exports = {
  DEFAULT_ANTI_ABUSE,
  normalizeName,
  nameBase,
  similarity,
  sanitizeDisplayName,
  TokenBucket,
  VoteGuard,
  PrankShield,
  GiftGuard,
  NoticeThrottle,
  ChatGuard,
  JoinGuard,
};

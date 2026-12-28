'use strict';
// Duel 5 Jalur registry: TikFinity normalized events -> BATTLE_* protocol
// messages for Godot (docs/11 section 6.1). This module owns WHO sits where
// (team/lane/slot), command/gift/like cooldowns and caps; Godot owns the
// fight itself (HP, KO, crystal, round timer).
//
// Hard rules (Sean, binding):
// - Gift NEVER buys KO or win score: every BATTLE_GIFT carries
//   adds_win_score:false; it only triggers a comedy intervention effect.
// - Unknown gifts must not crash and, for the first LIVE test, still fire a
//   generic tier-1 tomato_rain (unknown_gift:true) under strict caps, so
//   Sean can see the pipe work before gift mapping is verified from
//   fixtures. Known tier mapping stays config enabled+verified only
//   (pipeline resolves the tier; this module never invents a gift id).
// - SERANG alias TROLL, TAHAN alias COUNTER (pipeline maps the alias).
// - A viewer who types SERANG/TAHAN before JOIN is auto-joined first, then
//   attacks: rejecting them would only frustrate live viewers who missed
//   the JOIN instruction. Auto-join respects the same slot caps/waitlist.
//
// Clock: `now` returns milliseconds and is injectable for tests. The
// pipeline scales it with TW_SPEED so simulator cooldowns stay in
// match-seconds; at speed 1 (LIVE) it is plain wall-clock time.
const C = require('./constants');

const TEAMS = ['RED', 'BLUE'];
const otherTeam = (team) => (team === 'RED' ? 'BLUE' : 'RED');

function battleDefaults(config) {
  const b = (config && config.battle) || {};
  const giftTier = (config && config.cooldowns && config.cooldowns.giftTier) || {};
  const globalTier = (config && config.antiAbuse && config.antiAbuse.gift
    && config.antiAbuse.gift.globalTierCooldownSeconds) || {};
  return {
    lanes: b.lanes || C.BATTLE_LANES,
    mainPerTeam: b.mainPerTeam || C.BATTLE_MAIN_PER_TEAM,
    supportPerTeam: b.supportPerTeam || C.BATTLE_SUPPORT_PER_TEAM,
    serangCooldownSeconds: b.serangCooldownSeconds ?? C.BATTLE_SERANG_COOLDOWN_SECONDS,
    tahanCooldownSeconds: b.tahanCooldownSeconds ?? C.BATTLE_TAHAN_COOLDOWN_SECONDS,
    likeTarget: (config && config.likeTarget) || C.LIKE_TARGET,
    likeChaosCooldownSeconds: b.likeChaosCooldownSeconds
      ?? (config && config.cooldowns && config.cooldowns.likeCooldown)
      ?? C.BATTLE_LIKE_CHAOS_COOLDOWN_SECONDS,
    // One like event may contribute at most the full target, so a single
    // malformed/cumulative payload cannot chain-trigger chaos.
    likeCountCap: b.likeCountCap || (config && config.likeTarget) || C.LIKE_TARGET,
    unknownGiftPerSenderCooldownSeconds: b.unknownGiftPerSenderCooldownSeconds
      ?? C.BATTLE_UNKNOWN_GIFT_PER_SENDER_COOLDOWN_SECONDS,
    unknownGiftGlobalCooldownSeconds: b.unknownGiftGlobalCooldownSeconds
      ?? C.BATTLE_UNKNOWN_GIFT_GLOBAL_COOLDOWN_SECONDS,
    noticeCooldownSeconds: b.noticeCooldownSeconds ?? C.BATTLE_NOTICE_COOLDOWN_SECONDS,
    giftTierCooldownSeconds: {
      1: giftTier[1] ?? C.GIFT_TIER_COOLDOWN_SECONDS[1],
      2: giftTier[2] ?? C.GIFT_TIER_COOLDOWN_SECONDS[2],
      3: giftTier[3] ?? C.GIFT_TIER_COOLDOWN_SECONDS[3],
      4: giftTier[4] ?? C.GIFT_TIER_COOLDOWN_SECONDS[4],
    },
    giftGlobalTierCooldownSeconds: { 3: globalTier[3] || 0, 4: globalTier[4] || 0 },
  };
}

class BattleRegistry {
  constructor({ emit, logger, config, now = () => Date.now(), getTikFinityStatus = null } = {}) {
    if (typeof emit !== 'function') throw new Error('BattleRegistry requires emit(priority, type, payload)');
    this.emit = emit;
    this.logger = logger;
    this.cfg = battleDefaults(config);
    this.now = now;
    this.getTikFinityStatus = getTikFinityStatus;
    this.players = new Map(); // user_id -> player record
    this.waitlist = []; // {user_id, username, preferred_team, source, at}
    this.likeTotal = 0;
    this.likeChaosUntilMs = 0;
    this.lastUnknownGiftGlobalMs = -Infinity;
    this.lastUnknownGiftBySender = new Map();
    this.lastGiftBySenderTier = new Map(); // `${user_id}:${tier}` -> ms
    this.lastGiftGlobalTier = new Map(); // tier -> ms
    this.seenGiftEventIds = new Set();
    this.lastNoticeByUser = new Map(); // `${notice}:${user_id}` -> ms
    this.spectatorGiftLaneCursor = 0;
    this.stats = {
      joins: 0, rejoins: 0, waitlisted: 0, commands: 0, commandsOnCooldown: 0,
      autoJoins: 0, likes: 0, likeChaos: 0, gifts: 0, unknownGifts: 0,
      giftsOnCooldown: 0, duplicateGifts: 0,
    };
  }

  nowMs() { return this.now(); }

  teamPlayers(team) { return [...this.players.values()].filter((p) => p.team === team); }

  teamCounts(team) {
    const list = this.teamPlayers(team);
    return {
      main: list.filter((p) => p.slot === 'main').length,
      support: list.filter((p) => p.slot === 'support').length,
      total: list.length,
    };
  }

  // First free lane for (team, slot), or null when that slot row is full.
  // Lane order is slot order: main lane 0..4 fills first, support lane 0..4
  // sits behind the same-numbered main lane.
  freeLane(team, slot) {
    const cap = slot === 'main' ? this.cfg.mainPerTeam : this.cfg.supportPerTeam;
    const taken = new Set(this.teamPlayers(team)
      .filter((p) => p.slot === slot).map((p) => p.lane));
    for (let lane = 0; lane < Math.min(cap, this.cfg.lanes); lane += 1) {
      if (!taken.has(lane)) return lane;
    }
    return null;
  }

  joinPayload(player) {
    return {
      user_id: player.user_id, username: player.username, team: player.team,
      lane: player.lane, slot: player.slot, source: player.source,
    };
  }

  notice(notice, user, message, extra = {}) {
    const nowMs = this.nowMs();
    const key = `${notice}:${user && user.id}`;
    const last = this.lastNoticeByUser.get(key) || -Infinity;
    if (nowMs - last < this.cfg.noticeCooldownSeconds * 1000) return false;
    this.lastNoticeByUser.set(key, nowMs);
    this.emit('SYSTEM', 'SYSTEM_NOTICE', {
      notice,
      user_id: user ? String(user.id) : null,
      username: user ? user.username : null,
      message,
      ...extra,
    });
    return true;
  }

  // join(user, {preferredTeam, source}) -> player record | null (waitlisted).
  // - No team preference: the team with fewer players wins (tie -> fewer
  //   main, then RED), main slot before support.
  // - RED/BLUE preference: honored while that team has any free slot
  //   (main first, then support); otherwise the other team, otherwise
  //   waitlist + SYSTEM_NOTICE.
  // - source 'follow': support slot only (followers cheer from behind);
  //   support full on both teams -> notice, never silently a main slot.
  // - Same user joining again is idempotent: same team/lane/slot, the
  //   BATTLE_PLAYER_JOIN is re-emitted so a reconnected Godot re-syncs,
  //   never a double slot.
  join(user, { preferredTeam = null, source = 'join' } = {}) {
    const userId = String(user.id);
    const existing = this.players.get(userId);
    if (existing) {
      existing.username = user.username || existing.username;
      this.stats.rejoins += 1;
      this.emit('PLAYER_COMMAND', 'BATTLE_PLAYER_JOIN', this.joinPayload(existing));
      return existing;
    }
    const slotOrder = source === 'follow' ? ['support'] : ['main', 'support'];
    let teamOrder;
    if (TEAMS.includes(preferredTeam)) {
      teamOrder = [preferredTeam, otherTeam(preferredTeam)];
    } else if (source === 'follow') {
      teamOrder = [...TEAMS].sort((a, b) => {
        const ca = this.teamCounts(a); const cb = this.teamCounts(b);
        return (ca.support - cb.support) || (ca.total - cb.total)
          || (a === 'RED' ? -1 : 1);
      });
    } else {
      teamOrder = [...TEAMS].sort((a, b) => {
        const ca = this.teamCounts(a); const cb = this.teamCounts(b);
        return (ca.total - cb.total) || (ca.main - cb.main)
          || (a === 'RED' ? -1 : 1);
      });
    }
    for (const team of teamOrder) {
      for (const slot of slotOrder) {
        const lane = this.freeLane(team, slot);
        if (lane === null) continue;
        const player = {
          user_id: userId, username: user.username || userId, team, lane, slot,
          source: source === 'follow' ? 'follow' : 'join',
          joined_at_ms: this.nowMs(),
          last_command_ms: { SERANG: -Infinity, TAHAN: -Infinity },
        };
        this.players.set(userId, player);
        this.waitlist = this.waitlist.filter((w) => w.user_id !== userId);
        this.stats.joins += 1;
        this.emit('PLAYER_COMMAND', 'BATTLE_PLAYER_JOIN', this.joinPayload(player));
        return player;
      }
    }
    // Both teams full for the requested slot kind: waitlist + notice.
    if (!this.waitlist.some((w) => w.user_id === userId)) {
      this.waitlist.push({
        user_id: userId, username: user.username || userId,
        preferred_team: TEAMS.includes(preferredTeam) ? preferredTeam : null,
        source, at_ms: this.nowMs(),
      });
      if (this.waitlist.length > 200) this.waitlist.shift(); // bound memory
    }
    this.stats.waitlisted += 1;
    const position = this.waitlist.findIndex((w) => w.user_id === userId) + 1;
    if (source === 'follow') {
      this.notice('battle_follow_full', user,
        'Slot pendukung penuh, kamu masuk antrean. Ketik JOIN buat ikut antre petarung!',
        { waitlist_position: position });
    } else {
      this.notice('battle_waitlist', user,
        'Arena 5 lawan 5 penuh, kamu masuk antrean!',
        { team: TEAMS.includes(preferredTeam) ? preferredTeam : null, waitlist_position: position });
    }
    return null;
  }

  // command(user, 'SERANG'|'TAHAN') — aliases TROLL/COUNTER accepted here
  // too as a defensive second layer. Only registered players may command;
  // an unregistered viewer is auto-joined first (see header). Per-player
  // cooldown: SERANG 2s, TAHAN 5s (config/cooldowns.json "battle").
  command(user, rawCommand) {
    const command = { TROLL: 'SERANG', COUNTER: 'TAHAN' }[rawCommand] || rawCommand;
    if (command !== 'SERANG' && command !== 'TAHAN') return false;
    let player = this.players.get(String(user.id));
    if (!player) {
      player = this.join(user, { source: 'join' });
      if (!player) return false; // arena full: waitlist notice already sent
      this.stats.autoJoins += 1;
    }
    const cooldownSeconds = command === 'SERANG'
      ? this.cfg.serangCooldownSeconds : this.cfg.tahanCooldownSeconds;
    const nowMs = this.nowMs();
    if (nowMs - player.last_command_ms[command] < cooldownSeconds * 1000) {
      this.stats.commandsOnCooldown += 1;
      this.logger?.debug('battle_command_cooldown', {
        user_id: player.user_id, command, cooldown_seconds: cooldownSeconds,
      });
      return false;
    }
    player.last_command_ms[command] = nowMs;
    this.stats.commands += 1;
    this.emit('PLAYER_COMMAND', 'BATTLE_COMMAND', {
      user_id: player.user_id, username: player.username, team: player.team,
      lane: player.lane, slot: player.slot, command,
    });
    return true;
  }

  // like(count): accumulate toward the target (500). Reaching it fires
  // BATTLE_LIKE chaos:true once, resets the meter to 0 and starts the 60s
  // chaos cooldown; during cooldown the meter holds at target-1 (same
  // behavior as the legacy like meter) so the next chaos is ready to fire
  // the moment the cooldown ends. Payload total is the accumulated total
  // BEFORE reset, so Godot can show a full bar on the chaos beat.
  like(count) {
    const capped = Math.max(0, Math.min(Math.floor(Number(count)) || 0, this.cfg.likeCountCap));
    if (capped === 0) return false;
    this.stats.likes += capped;
    this.likeTotal += capped;
    let chaos = false;
    let total = this.likeTotal;
    if (this.likeTotal >= this.cfg.likeTarget) {
      if (this.nowMs() >= this.likeChaosUntilMs) {
        chaos = true;
        this.stats.likeChaos += 1;
        this.likeTotal = 0;
        this.likeChaosUntilMs = this.nowMs() + this.cfg.likeChaosCooldownSeconds * 1000;
      } else {
        this.likeTotal = this.cfg.likeTarget - 1;
        total = this.likeTotal;
      }
    }
    this.emit('COMMUNITY', 'BATTLE_LIKE', {
      count: capped, total, target: this.cfg.likeTarget, chaos,
    });
    return true;
  }

  // gift(user, {tier, giftLabel, unknownGift, eventId, cooldownSeconds})
  // team/lane in the payload identify the SENDER's side: a registered
  // player's own team/lane; a spectator gift is assigned to the team with
  // fewer players (tie -> RED) and a round-robin lane so effects spread
  // across lanes. Godot decides which opponent/lane the effect hits.
  // A spectator gift never takes a player slot.
  gift(user, { tier, giftLabel = null, unknownGift = false, eventId = null, cooldownSeconds = null } = {}) {
    const safeTier = unknownGift ? 1 : Math.floor(Number(tier));
    if (!C.BATTLE_GIFT_EFFECTS[safeTier]) {
      this.logger?.warn('battle_gift_invalid_tier', { tier: tier ?? null });
      return false;
    }
    if (eventId) {
      if (this.seenGiftEventIds.has(eventId)) {
        this.stats.duplicateGifts += 1;
        return false; // replayed gift event: dedup, never double-fire
      }
      this.seenGiftEventIds.add(eventId);
      if (this.seenGiftEventIds.size > 10000) {
        const it = this.seenGiftEventIds.values();
        for (let i = 0; i < 2000; i += 1) this.seenGiftEventIds.delete(it.next().value);
      }
    }
    const nowMs = this.nowMs();
    const userId = String(user.id);
    if (unknownGift) {
      const lastSender = this.lastUnknownGiftBySender.get(userId) ?? -Infinity;
      if (nowMs - lastSender < this.cfg.unknownGiftPerSenderCooldownSeconds * 1000
        || nowMs - this.lastUnknownGiftGlobalMs < this.cfg.unknownGiftGlobalCooldownSeconds * 1000) {
        this.stats.giftsOnCooldown += 1;
        this.logger?.info('battle_unknown_gift_capped', { user_id: userId });
        return false;
      }
    } else {
      const perSenderSeconds = cooldownSeconds ?? this.cfg.giftTierCooldownSeconds[safeTier];
      const lastSender = this.lastGiftBySenderTier.get(`${userId}:${safeTier}`) ?? -Infinity;
      const globalSeconds = this.cfg.giftGlobalTierCooldownSeconds[safeTier] || 0;
      const lastGlobal = this.lastGiftGlobalTier.get(safeTier) ?? -Infinity;
      if (nowMs - lastSender < perSenderSeconds * 1000
        || nowMs - lastGlobal < globalSeconds * 1000) {
        this.stats.giftsOnCooldown += 1;
        this.logger?.info('battle_gift_cooldown', { user_id: userId, tier: safeTier });
        return false;
      }
    }
    const player = this.players.get(userId);
    let team; let lane;
    if (player) {
      team = player.team; lane = player.lane;
    } else {
      const red = this.teamCounts('RED').total;
      const blue = this.teamCounts('BLUE').total;
      team = red <= blue ? 'RED' : 'BLUE';
      lane = this.spectatorGiftLaneCursor % this.cfg.lanes;
      this.spectatorGiftLaneCursor += 1;
    }
    if (unknownGift) {
      this.lastUnknownGiftBySender.set(userId, nowMs);
      this.lastUnknownGiftGlobalMs = nowMs;
      this.stats.unknownGifts += 1;
    } else {
      this.lastGiftBySenderTier.set(`${userId}:${safeTier}`, nowMs);
      this.lastGiftGlobalTier.set(safeTier, nowMs);
    }
    this.stats.gifts += 1;
    this.emit('GIFT', 'BATTLE_GIFT', {
      user_id: userId,
      username: user.username || userId,
      team,
      lane,
      tier: safeTier,
      effect: C.BATTLE_GIFT_EFFECTS[safeTier],
      gift_label: giftLabel || (unknownGift ? 'Gift tak dikenal' : `Gift tier ${safeTier}`),
      unknown_gift: Boolean(unknownGift),
      adds_win_score: false, // gift = intervensi komedi, bukan kemenangan
    });
    return true;
  }

  // Snapshot for WELCOME/MATCH_STATE (docs/11 section 6.1): roster sorted
  // RED main, RED support, BLUE main, BLUE support, lane ascending.
  snapshot() {
    const order = { RED: 0, BLUE: 1 };
    const slotOrder = { main: 0, support: 1 };
    const battlePlayers = [...this.players.values()]
      .sort((a, b) => (order[a.team] - order[b.team])
        || (slotOrder[a.slot] - slotOrder[b.slot]) || (a.lane - b.lane))
      .map((p) => ({
        user_id: p.user_id, username: p.username, team: p.team, lane: p.lane, slot: p.slot,
      }));
    const snap = {
      battle_players: battlePlayers,
      battle_like: { total: this.likeTotal, target: this.cfg.likeTarget },
      battle_waitlist: this.waitlist.length,
    };
    if (this.getTikFinityStatus) snap.tikfinity_status = this.getTikFinityStatus();
    return snap;
  }
}

module.exports = { BattleRegistry, battleDefaults };

'use strict';
// Normalized event -> game action (docs/09 section 7).
// Legacy mode (default): all match logic/scoring lives in match.js (single
// source of truth); this file only parses chat commands and routes
// gift/like events. Chat commands (case-insensitive, optional "!"): JOIN,
// RED, BLUE, TROLL [PRANK_ID], COUNTER [PRANK_ID], REVENGE [PRANK_ID],
// VOTE <username>. During CHALLENGE, a plain chat word is a TEBAK KATA
// KILAT answer. The optional PRANK_ID is an additive extension; plain
// TROLL still works and picks the next prank in rotation.
// Battle mode (battle:true, Duel 5 Jalur): JOIN/RED/BLUE assign team/lane/
// slot in battle.js, SERANG (alias TROLL) attacks, TAHAN (alias COUNTER)
// defends, follow joins as support, like 500 = chaos, gift = BATTLE_GIFT
// comedy intervention that never adds win score. Legacy stays the default
// so existing tests/behavior are unchanged.
const { MatchEngine } = require('./match');
const { BattleRegistry } = require('./battle');
const { ChatGuard } = require('./antiabuse');
const { canonicalConfig } = require('./config');

const COMMANDS = ['JOIN', 'RED', 'BLUE', 'TROLL', 'COUNTER', 'REVENGE', 'VOTE',
  'SERANG', 'TAHAN'];
// Duel 5 Jalur aliases: TROLL means SERANG, COUNTER means TAHAN. In legacy
// mode SERANG/TAHAN map back onto TROLL/COUNTER so both vocabularies work
// in either mode; the canonical command returned depends on the mode.
const BATTLE_ALIASES = { TROLL: 'SERANG', COUNTER: 'TAHAN' };
const LEGACY_ALIASES = { SERANG: 'TROLL', TAHAN: 'COUNTER' };

// Case-insensitive, optional "!" prefix, first word must match exactly (docs/09 6.6).
function parseCommand(text, { battle = false } = {}) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim().replace(/^!/, '');
  const [head, ...rest] = trimmed.split(/\s+/);
  let command = (head || '').toUpperCase();
  if (!COMMANDS.includes(command)) return null;
  command = battle
    ? (BATTLE_ALIASES[command] || command)
    : (LEGACY_ALIASES[command] || command);
  return { command, arg: rest.join(' ').trim() || null };
}

class Pipeline {
  constructor({ server, logger, speed = 1, config, battle = false,
    getTikFinityStatus = null, now = null }) {
    this.server = server;
    this.logger = logger;
    this.battle = Boolean(battle);
    this.speed = speed;
    if (this.battle) {
      this.config = config || canonicalConfig();
      this.engine = null;
      // Battle cooldowns run on a speed-scaled clock (match-seconds), the
      // same trick the legacy engine uses, so the simulator at TW_SPEED>1
      // does not eat real-time cooldowns. Speed 1 (LIVE) = wall clock.
      const startRealMs = Date.now();
      const scaledNow = now || (() => startRealMs + (Date.now() - startRealMs) * speed);
      this.battleRegistry = new BattleRegistry({
        emit: (priority, type, payload) => server.enqueue(priority, type, payload),
        logger,
        config: this.config,
        now: scaledNow,
        getTikFinityStatus,
      });
      this.chatGuard = new ChatGuard(this.config.antiAbuse.chat);
      return;
    }
    this.battleRegistry = null;
    this.engine = new MatchEngine({
      emit: (priority, type, payload) => {
        const result = server.enqueue(priority, type, payload);
        if (type === 'MATCH_STATE' && typeof server.setMatchState === 'function') {
          server.setMatchState(payload); // reconnect snapshot stays current
        }
        return result;
      },
      logger,
      speed,
      config,
    });
    this.config = this.engine.config;
    // Anti-abuse (docs/22): per-user + global chat rate limit and identical
    // command coalescing, so spam/flood cannot starve legitimate events.
    // Clock follows the engine match clock (scales with TW_SPEED).
    this.chatGuard = new ChatGuard(this.config.antiAbuse.chat);
  }

  get players() {
    return this.battle ? this.battleRegistry.players : this.engine.players;
  }

  // Snapshot callback for the server WELCOME/MATCH_STATE (docs/11 6.1);
  // null in legacy mode, where the server sends battle_players: [].
  getBattleSnapshot() {
    return this.battle ? this.battleRegistry.snapshot() : null;
  }

  startMatch() {
    if (this.battle) {
      // No phase engine in battle mode: Godot Battle5Lane runs its own
      // rounds. Announce readiness + roster so a (re)connected Godot syncs.
      const snap = this.battleRegistry.snapshot();
      this.server.enqueue('MATCH_STATE', 'MATCH_STATE', {
        state: 'IDLE', match_id: 'battle_5_lane', mode: 'battle',
        battle_players: snap.battle_players,
        ...(snap.tikfinity_status ? { tikfinity_status: snap.tikfinity_status } : {}),
      });
      return true;
    }
    return this.engine.start();
  }

  stop() { if (this.engine) this.engine.stop(); }

  handleNormalized(event) {
    try {
      if (this.battle) return this.handleBattleNormalized(event);
      if (event.type === 'chat') return this.handleChat(event);
      if (event.type === 'gift') return this.handleGift(event);
      if (event.type === 'like') return this.engine.addLikes(Math.min(event.data.count || 1, 10000));
      // follow/share/subscribe: cosmetic notice only.
      this.server.enqueue('COSMETIC', 'SYSTEM_NOTICE', {
        notice: event.type, message: `${event.user.username} ${event.type}`,
      });
      return true;
    } catch (err) {
      this.logger?.error('pipeline_error', { error: String(err && err.message), type: event.type });
      return false;
    }
  }

  handleChat(event) {
    if (!this.chatGuard.allow(
      event.user.id, event.data.text, this.engine.syncClock())) {
      return false; // rate-limited or coalesced duplicate; counted in stats
    }
    const parsed = parseCommand(event.data.text);
    if (!parsed) {
      // TEBAK KATA KILAT: plain word in CHALLENGE = challenge answer.
      if (this.engine.state === 'CHALLENGE') {
        return this.engine.challengeAnswer(event.user, event.data.text);
      }
      return false; // ordinary chat: no protocol event
    }
    const user = event.user;
    switch (parsed.command) {
      case 'JOIN': return this.engine.join(user, null);
      case 'RED': case 'BLUE': return this.engine.join(user, parsed.command);
      case 'TROLL': return this.engine.troll(user, parsed.arg);
      case 'COUNTER': return this.engine.counter(user, parsed.arg);
      case 'REVENGE': return this.engine.revenge(user, parsed.arg);
      case 'VOTE': return parsed.arg ? this.engine.vote(user, parsed.arg) : false;
      default: return false;
    }
  }

  // --- Duel 5 Jalur routing -------------------------------------------------
  handleBattleNormalized(event) {
    if (event.type === 'chat') return this.handleBattleChat(event);
    if (event.type === 'gift') return this.handleBattleGift(event);
    if (event.type === 'like') return this.battleRegistry.like(event.data.count || 1);
    if (event.type === 'follow') {
      // Follow = join the support row; full support -> SYSTEM_NOTICE.
      return this.battleRegistry.join(event.user, { source: 'follow' }) !== null;
    }
    // share/subscribe/room_user: cosmetic notice only.
    this.server.enqueue('COSMETIC', 'SYSTEM_NOTICE', {
      notice: event.type, message: `${event.user.username} ${event.type}`,
    });
    return true;
  }

  handleBattleChat(event) {
    if (!this.chatGuard.allow(
      event.user.id, event.data.text, this.battleRegistry.nowMs())) {
      return false; // rate-limited or coalesced duplicate; counted in stats
    }
    const parsed = parseCommand(event.data.text, { battle: true });
    if (!parsed) return false; // ordinary chat: no protocol event
    const user = event.user;
    switch (parsed.command) {
      case 'JOIN': return this.battleRegistry.join(user, {}) !== null;
      case 'RED': case 'BLUE':
        return this.battleRegistry.join(user, { preferredTeam: parsed.command }) !== null;
      case 'SERANG': case 'TAHAN':
        // Unregistered viewer: battle.js auto-joins first, then commands.
        return this.battleRegistry.command(user, parsed.command);
      default:
        this.logger?.debug('battle_command_ignored', { command: parsed.command });
        return false; // REVENGE/VOTE belong to the legacy match mode
    }
  }

  // Battle gift: only enabled+verified config mappings (or an explicit
  // simulator tier) carry a real tier. An unknown real gift does NOT crash
  // and, for the LIVE test, fires a generic tier-1 tomato_rain with
  // unknown_gift:true under per-sender/global caps (battle.js). Either way
  // adds_win_score:false — gift never buys KO or the win.
  handleBattleGift(event) {
    let tier = event.data.simulated_tier;
    let cooldownSeconds = null;
    if (!tier && event.data.gift_key) {
      const mapping = (this.config.giftMappings || [])
        .find((m) => m.gift_id === event.data.gift_key);
      if (mapping) { tier = mapping.tier; cooldownSeconds = mapping.cooldown_seconds; }
    }
    if (tier && tier >= 1 && tier <= 4) {
      return this.battleRegistry.gift(event.user, {
        tier,
        giftLabel: event.data.gift_label || `Simulated tier ${tier} gift`,
        unknownGift: false,
        eventId: event.event_id || null,
        cooldownSeconds,
      });
    }
    this.logger?.info('battle_gift_unknown_generic', {
      gift_key: event.data.gift_key || null, unverified: true,
    });
    return this.battleRegistry.gift(event.user, {
      tier: 1,
      giftLabel: event.data.gift_label || 'Gift tak dikenal',
      unknownGift: true,
      eventId: event.event_id || null,
    });
  }

  // Real TikFinity gifts: config/gifts.json mappings are all disabled and
  // UNVERIFIED until fixtures exist, so unknown gifts are ignored + logged
  // (docs/13 unknown_gift_behavior). Simulator gifts carry an explicit tier
  // (and optionally an explicit prank). Gift NEVER adds win score.
  handleGift(event) {
    let tier = event.data.simulated_tier;
    let mappedPrank = null;
    if (!tier && event.data.gift_key) {
      // Real gift: only enabled+verified config mappings fire (placeholder
      // UNVERIFIED_GIFT_ID entries are filtered out by the config loader).
      const mapping = (this.config.giftMappings || [])
        .find((m) => m.gift_id === event.data.gift_key);
      if (mapping) { tier = mapping.tier; mappedPrank = mapping.prank_id; }
    }
    if (!tier || tier < 1 || tier > 4) {
      this.logger?.info('gift_unknown_ignored', { gift_key: event.data.gift_key || null, unverified: true });
      return false;
    }
    return this.engine.gift(event.user, {
      tier,
      prankArg: event.data.simulated_prank || mappedPrank || null,
      giftLabel: event.data.gift_label || `Simulated tier ${tier} gift`,
      eventId: event.event_id || null, // dedup replayed gift events
    });
  }
}

module.exports = { Pipeline, parseCommand, BATTLE_ALIASES };

'use strict';
// Normalized event -> MatchEngine action (docs/09 section 7).
// All match logic/scoring lives in match.js (single source of truth);
// this file only parses chat commands and routes gift/like events.
// Chat commands (case-insensitive, optional "!"): JOIN, RED, BLUE,
// TROLL [PRANK_ID], COUNTER [PRANK_ID], REVENGE [PRANK_ID], VOTE <username>.
// During CHALLENGE, a plain chat word is a TEBAK KATA KILAT answer.
// The optional PRANK_ID is an additive extension; plain TROLL still works
// and picks the next prank in rotation.
const { MatchEngine } = require('./match');
const { ChatGuard } = require('./antiabuse');

const COMMANDS = ['JOIN', 'RED', 'BLUE', 'TROLL', 'COUNTER', 'REVENGE', 'VOTE'];

// Case-insensitive, optional "!" prefix, first word must match exactly (docs/09 6.6).
function parseCommand(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim().replace(/^!/, '');
  const [head, ...rest] = trimmed.split(/\s+/);
  const command = (head || '').toUpperCase();
  if (!COMMANDS.includes(command)) return null;
  return { command, arg: rest.join(' ').trim() || null };
}

class Pipeline {
  constructor({ server, logger, speed = 1, config }) {
    this.server = server;
    this.logger = logger;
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

  get players() { return this.engine.players; }
  startMatch() { return this.engine.start(); }
  stop() { this.engine.stop(); }

  handleNormalized(event) {
    try {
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

module.exports = { Pipeline, parseCommand };

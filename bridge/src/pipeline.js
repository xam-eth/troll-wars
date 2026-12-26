'use strict';
// Normalized event -> protocol message(s) for Godot (docs/09 section 7).
// Skeleton scope: JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE chat commands,
// gift tier effects, like meter. Cooldowns/rate limits/match-phase gating
// are later phases (docs/27); gift NEVER adds win score.
const { PRANKS, LIKE_TARGET, MAX_PER_TEAM } = require('./constants');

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
  constructor({ server, logger }) {
    this.server = server;
    this.logger = logger;
    this.players = new Map(); // user_id -> { user_id, username, team }
    this.likeCurrent = 0;
    this.prankCursor = 0;
  }

  nextPrank() {
    const prank = PRANKS[this.prankCursor % PRANKS.length];
    this.prankCursor += 1;
    return prank;
  }

  teamCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team) n += 1;
    return n;
  }

  opponentOf(userId) {
    const me = this.players.get(userId);
    for (const p of this.players.values()) {
      if (p.user_id !== userId && (!me || p.team !== me.team)) return p;
    }
    return null;
  }

  joinPlayer(user, team) {
    const existing = this.players.get(user.id);
    const chosen = team || (existing && existing.team) ||
      (this.teamCount('RED') <= this.teamCount('BLUE') ? 'RED' : 'BLUE');
    if (!existing && this.teamCount(chosen) >= MAX_PER_TEAM) {
      this.logger?.warn('join_rejected_team_full', { team: chosen });
      return false;
    }
    this.players.set(user.id, { user_id: user.id, username: user.username, team: chosen });
    this.server.enqueue('PLAYER_COMMAND', 'PLAYER_JOIN',
      { user_id: user.id, username: user.username, team: chosen });
    return true;
  }

  handleNormalized(event) {
    try {
      if (event.type === 'chat') return this.handleChat(event);
      if (event.type === 'gift') return this.handleGift(event);
      if (event.type === 'like') return this.addLikes(event.data.count || 1);
      // follow/share/subscribe: cosmetic notice only in skeleton.
      this.server.enqueue('COSMETIC', 'SYSTEM_NOTICE', {
        notice: event.type, tikfinity_status: 'connected',
        message: `${event.user.username} ${event.type}`,
      });
      return true;
    } catch (err) {
      this.logger?.error('pipeline_error', { error: String(err && err.message), type: event.type });
      return false;
    }
  }

  handleChat(event) {
    const parsed = parseCommand(event.data.text);
    if (!parsed) return false; // ordinary chat: activity only, no protocol event
    const user = event.user;
    switch (parsed.command) {
      case 'JOIN': return this.joinPlayer(user, null);
      case 'RED': case 'BLUE': {
        if (!this.players.has(user.id)) return this.joinPlayer(user, parsed.command);
        this.players.get(user.id).team = parsed.command;
        this.server.enqueue('PLAYER_COMMAND', 'TEAM_SELECT', { user_id: user.id, team: parsed.command });
        return true;
      }
      case 'TROLL': case 'COUNTER': case 'REVENGE': {
        const target = this.opponentOf(user.id);
        if (!target) {
          this.logger?.info('prank_dropped_no_target', { command: parsed.command });
          return false;
        }
        const type = { TROLL: 'PRANK_TRIGGER', COUNTER: 'COUNTER_TRIGGER', REVENGE: 'REVENGE_TRIGGER' }[parsed.command];
        this.server.enqueue('PLAYER_COMMAND', type, {
          prank_id: this.nextPrank(), source_user_id: user.id, target_user_id: target.user_id,
        });
        return true;
      }
      case 'VOTE': {
        if (!parsed.arg) return false;
        const target = [...this.players.values()]
          .find((p) => p.username.toLowerCase() === parsed.arg.toLowerCase());
        if (!target) return false;
        this.server.enqueue('COMMUNITY', 'VOTE_CAST',
          { voter_user_id: user.id, target_user_id: target.user_id });
        return true;
      }
      default: return false;
    }
  }

  // Real TikFinity gifts: config/gifts.json mappings are all disabled and
  // UNVERIFIED until fixtures exist, so unknown gifts are ignored + logged
  // (docs/13 unknown_gift_behavior). Simulator gifts carry an explicit tier.
  handleGift(event) {
    const tier = event.data.simulated_tier;
    if (!tier || tier < 1 || tier > 4) {
      this.logger?.info('gift_unknown_ignored', { gift_key: event.data.gift_key || null, unverified: true });
      return false;
    }
    const target = this.opponentOf(event.user.id);
    const payload = {
      tier,
      prank_id: this.nextPrank(),
      source_user_id: event.user.id,
      source_username: event.user.username,
      gift_label: event.data.gift_label || `Simulated tier ${tier} gift`,
    };
    if (target) payload.target_user_id = target.user_id;
    // No score field, ever (docs/11 GIFT_EFFECT).
    this.server.enqueue('GIFT', 'GIFT_EFFECT', payload);
    return true;
  }

  addLikes(count) {
    this.likeCurrent += Math.max(0, Math.floor(count));
    if (this.likeCurrent >= LIKE_TARGET) {
      this.likeCurrent = 0;
      this.server.enqueue('COMMUNITY', 'COMMUNITY_CHAOS',
        { trigger: 'like_meter', prank_id: 'FOAM_EXPLOSION' });
    }
    this.server.enqueue('COMMUNITY', 'LIKE_METER',
      { current: this.likeCurrent, target: LIKE_TARGET, cooldown_seconds_left: 0 });
    return true;
  }
}

module.exports = { Pipeline, parseCommand };

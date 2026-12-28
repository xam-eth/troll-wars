'use strict';
// Canonical values: docs/CANONICAL-CONSTANTS.md. Do not diverge here.
module.exports = {
  PROTOCOL_VERSION: '1.0',
  BRIDGE_HOST: '127.0.0.1',
  BRIDGE_PORT: 8765,
  // COMMUNITY-VERIFIED, OFFICIALLY UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION
  TIKFINITY_URL: 'ws://127.0.0.1:21213/',
  QUEUE_MAX: 500,
  QUEUE_TTL_MS: 30000,
  // Highest first: SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC
  PRIORITIES: ['SYSTEM', 'MATCH_STATE', 'GIFT', 'PLAYER_COMMAND', 'COMMUNITY', 'COSMETIC'],
  TEAMS: ['RED', 'BLUE'],
  STATES: ['BOOT', 'CONNECTING', 'IDLE', 'CHALLENGE', 'JOIN', 'MATCH', 'REVENGE',
    'FINAL_CHAOS', 'RESULT', 'RECONNECTING', 'ERROR'],
  PRANKS: ['GIANT_HEAD', 'TINY_BODY', 'CLOWN_TRANSFORM', 'SLIPPERY_FLOOR', 'TOMATO_RAIN',
    'FOAM_EXPLOSION', 'STICKY_NET', 'WIND_BLAST', 'GRAVITY_FLIP', 'FUNNY_FACE',
    'SILLY_DANCE', 'REVERSE_CONTROL'],
  // Message types per docs/11_WEBSOCKET_PROTOCOL.md section 6 (exact names).
  MESSAGE_TYPES: ['HELLO', 'WELCOME', 'PLAYER_JOIN', 'PLAYER_LEAVE', 'TEAM_SELECT',
    'PRANK_TRIGGER', 'COUNTER_TRIGGER', 'REVENGE_TRIGGER', 'GIFT_EFFECT', 'LIKE_METER',
    'COMMUNITY_CHAOS', 'MATCH_STATE', 'SCORE_UPDATE', 'RESULT', 'VOTE_CAST',
    'SYSTEM_NOTICE', 'PING', 'PONG', 'ACK', 'ERROR',
    // Duel 5 Jalur (additive in protocol 1.0, docs/11 section 6.1):
    'BATTLE_PLAYER_JOIN', 'BATTLE_COMMAND', 'BATTLE_GIFT', 'BATTLE_LIKE'],
  LIKE_TARGET: 500,
  MAX_PLAYERS: 24,
  MAX_PER_TEAM: 12,
};
// --- Match engine (bridge/src/match.js) -------------------------------------
// SINGLE SOURCE OF TRUTH for match logic = bridge MatchEngine (state machine
// timing, registry, rivalry, scoring 30/30/25/15, voting, counter window,
// revenge rights). Godot renders + mirrors the HUD timer from MATCH_STATE.
// This intentionally supersedes docs/03 section 4 (Godot MatchClock) and the
// Godot->Bridge direction of SCORE_UPDATE/RESULT in docs/11 section 6: one
// clock in the bridge is unit-testable with node:test and cannot diverge
// from the event pipeline. Protocol stays "1.0"; payloads only gain fields.
Object.assign(module.exports, {
  PHASE_DURATIONS_SECONDS: { CHALLENGE: 15, JOIN: 15, MATCH: 45, REVENGE: 30, FINAL_CHAOS: 15, RESULT: 10 },
  SCORE_WEIGHTS: { challenge: 0.30, voting: 0.30, counter: 0.25, activity: 0.15 }, // gift = 0, always
  CHALLENGE_MAX_POINTS: 10, // TEBAK KATA KILAT max per round, see challenge.js
  ACTIVITY_MAX_POINTS: 11, // docs/15 A-15.5 phase caps 1+4+3+2+1(vote)
  COUNTER_WINDOW_SECONDS: 5,
  PRANK_COOLDOWN_SECONDS: 8,
  JOIN_COOLDOWN_SECONDS: 5,
  GIFT_TIER_COOLDOWN_SECONDS: { 1: 5, 2: 10, 3: 20, 4: 45 },
  GIFT_TIER_DEFAULT_PRANK: { 1: 'TOMATO_RAIN', 2: 'CLOWN_TRANSFORM', 3: 'STICKY_NET', 4: 'FOAM_EXPLOSION' },
  LIKE_COOLDOWN_SECONDS: 60,
  VOTE_DENOMINATOR_MIN: 3, // docs/15 A-15.3
});

// --- Duel 5 Jalur battle registry (bridge/src/battle.js) -------------------
// Additive protocol 1.0 message types; gift NEVER buys KO/win score
// (adds_win_score:false on every BATTLE_GIFT). Tunables live in
// config/cooldowns.json "battle" with these as canonical fallback.
Object.assign(module.exports, {
  BATTLE_LANES: 5,
  BATTLE_MAIN_PER_TEAM: 5,
  BATTLE_SUPPORT_PER_TEAM: 5,
  BATTLE_SERANG_COOLDOWN_SECONDS: 2,
  BATTLE_TAHAN_COOLDOWN_SECONDS: 5,
  BATTLE_LIKE_CHAOS_COOLDOWN_SECONDS: 60,
  BATTLE_UNKNOWN_GIFT_PER_SENDER_COOLDOWN_SECONDS: 10,
  BATTLE_UNKNOWN_GIFT_GLOBAL_COOLDOWN_SECONDS: 3,
  BATTLE_NOTICE_COOLDOWN_SECONDS: 10,
  BATTLE_GIFT_EFFECTS: { 1: 'tomato_rain', 2: 'foam', 3: 'sticky_net', 4: 'chaos' },
});

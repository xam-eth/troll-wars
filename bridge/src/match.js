'use strict';
// TROLL WARS match engine — SINGLE SOURCE OF TRUTH for match logic.
//
// The bridge owns: state machine + phase timing (15/15/45/30/15/10),
// player registry (max 24 active, 12/team, overflow queue), personal
// rivalry pairing, scoring (Challenge 30 / Voting 30 / Counter 25 /
// Activity 15; gift NEVER adds win score), voting, counter window (5s),
// revenge rights (1x per REVENGE phase), gift tier targeting, like meter.
// Godot is a renderer: it mirrors state/HUD timer from MATCH_STATE and
// draws prank/gift/vote/result visuals from protocol 1.0 events.
// Rationale + deviation from docs/03 section 4: bridge/src/constants.js.
//
// Time model: engine clock runs in "match milliseconds" = real elapsed *
// speed. TW_SPEED=20 makes a 130s match take 6.5s real (smoke tests);
// cooldowns/windows scale with it, so gameplay ratios never change.
// All durations in payloads: *_seconds = match seconds, *_real_seconds =
// wall-clock seconds Godot should animate with.
const {
  PRANKS, TEAMS, MAX_PLAYERS, MAX_PER_TEAM, LIKE_TARGET,
  PHASE_DURATIONS_SECONDS, SCORE_WEIGHTS, CHALLENGE_MAX_POINTS,
  ACTIVITY_MAX_POINTS, COUNTER_WINDOW_SECONDS, PRANK_COOLDOWN_SECONDS,
  JOIN_COOLDOWN_SECONDS, GIFT_TIER_COOLDOWN_SECONDS, GIFT_TIER_DEFAULT_PRANK,
  LIKE_COOLDOWN_SECONDS, VOTE_DENOMINATOR_MIN,
} = require('./constants');

const NEXT_PHASE = {
  CHALLENGE: 'JOIN', JOIN: 'MATCH', MATCH: 'REVENGE',
  REVENGE: 'FINAL_CHAOS', FINAL_CHAOS: 'RESULT', RESULT: 'CHALLENGE',
};
const VOTE_PHASES = ['CHALLENGE', 'JOIN', 'MATCH', 'REVENGE', 'FINAL_CHAOS'];
const BATTLE_PHASES = ['MATCH', 'REVENGE', 'FINAL_CHAOS'];
// docs/15 A-15.5 activity caps per phase bucket (max total 11).
const ACTIVITY_CAPS = { EARLY: 1, MATCH: 4, REVENGE: 3, FINAL_CHAOS: 2, VOTE: 1 };

class MatchEngine {
  // emit(priority, eventType, payload) — server.enqueue in production,
  // a collector in tests. now() injectable for deterministic unit tests.
  constructor({ emit, logger, speed = 1, now = () => Date.now(), autoAdvance = true, rng = Math.random } = {}) {
    if (typeof emit !== 'function') throw new Error('MatchEngine requires emit(priority,type,payload)');
    this.emit = emit;
    this.logger = logger;
    this.speed = speed > 0 ? speed : 1;
    this.nowFn = now;
    this.autoAdvance = autoAdvance;
    this.rng = rng;
    this.state = 'IDLE';
    this.round = 0;
    this.started = false;
    this.timer = null;
    this._lastRealMs = this.nowFn();
    this._matchMs = 0;
    this.phaseStartMatchMs = 0;
    this.players = new Map(); // user_id -> player record (active + queued)
    this.votesByVoter = new Map(); // voter_user_id -> target_user_id
    this.joinSeq = 0;
    this.prankCursor = 0;
    this.likeCurrent = 0;
    this.likeCooldownUntilMatchMs = 0;
    this.senderPrankAt = new Map(); // cooldown for non-player senders too
    this.senderGiftAt = new Map(); // `${user_id}:${tier}` -> matchMs
    this.lastResult = null;
  }

  // --- clock ---------------------------------------------------------------
  syncClock() {
    const real = this.nowFn();
    this._matchMs += Math.max(0, real - this._lastRealMs) * this.speed;
    this._lastRealMs = real;
    return this._matchMs;
  }

  phaseDurationSeconds(state = this.state) { return PHASE_DURATIONS_SECONDS[state] || 0; }

  phaseSecondsLeft() { // match seconds
    const dur = this.phaseDurationSeconds();
    if (!dur) return 0;
    return Math.max(0, dur - (this.syncClock() - this.phaseStartMatchMs) / 1000);
  }

  // --- lifecycle -------------------------------------------------------------
  start() {
    if (this.started) return false;
    this.started = true;
    this.round = 1;
    this.enterPhase('CHALLENGE');
    return true;
  }

  stop() {
    this.started = false;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
  }

  enterPhase(state, scheduledStartMatchMs = null) {
    this.state = state;
    // Self-correcting clock: phase starts at its scheduled deadline, so a
    // late timer shortens the next phase instead of drifting the whole match
    // away from simulator/host timing. Manual advance (tests) uses now.
    const nowMs = this.syncClock();
    this.phaseStartMatchMs = (this.autoAdvance && scheduledStartMatchMs !== null &&
      nowMs - scheduledStartMatchMs < this.phaseDurationSeconds(state) * 1000)
      ? scheduledStartMatchMs : nowMs;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (state === 'MATCH') this.pairRivals();
    if (state === 'RESULT') this.publishResult();
    const dur = this.phaseDurationSeconds(state);
    if (this.autoAdvance && dur > 0) {
      const leftMatchMs = Math.max(0, this.phaseStartMatchMs + dur * 1000 - this.syncClock());
      this.timer = setTimeout(() => this.advancePhase(), leftMatchMs / this.speed);
      this.timer.unref?.();
    }
    this.logger?.info('match_phase', { state, round: this.round, duration_seconds: dur, speed: this.speed });
    this.emit('MATCH_STATE', 'MATCH_STATE', this.snapshot());
    if (state !== 'RESULT') this.emitScore(); // RESULT already emits score+result
  }

  advancePhase() {
    if (!this.started && this.state === 'IDLE') return this.state;
    let next = NEXT_PHASE[this.state];
    if (!next) return this.state;
    if (this.state === 'JOIN' && !this.canStartBattle()) {
      // docs/03: fewer than 2 players (or one team empty) -> call again.
      this.notice('waiting_for_players', 'Butuh minimal 1 pemain RED dan 1 BLUE. Ketik JOIN / RED / BLUE!');
      next = 'CHALLENGE';
    }
    if (this.state === 'RESULT' && next === 'CHALLENGE') {
      this.round += 1;
      this.resetRound();
    }
    const scheduledStart = this.phaseStartMatchMs + this.phaseDurationSeconds() * 1000;
    this.enterPhase(next, scheduledStart);
    return this.state;
  }

  canStartBattle() {
    const active = this.activePlayers();
    return active.length >= 2 &&
      active.some((p) => p.team === 'RED') && active.some((p) => p.team === 'BLUE');
  }

  resetRound() {
    for (const p of this.players.values()) {
      p.challengePoints = 0; p.votes = 0; p.counterSuccess = 0;
      p.counterOpportunities = 0; p.activityPoints = 0; p.activityByBucket = {};
      p.revengeReady = false; p.revengeUsed = false; p.lastAttackerId = null;
      p.counterWindow = null; p.rivalId = null;
    }
    this.votesByVoter.clear();
    this.promoteQueued();
    this.reslot();
    this.notice('round_reset', `Ronde ${this.round} dimulai! Skor direset.`);
  }

  // --- registry ---------------------------------------------------------------
  activePlayers() { return [...this.players.values()].filter((p) => p.active); }
  teamPlayers(team) { return this.activePlayers().filter((p) => p.team === team); }

  newPlayer(user, team) {
    return {
      user_id: user.id, username: user.username, team, active: false, queued: true,
      joinSeq: (this.joinSeq += 1), slot: -1, rivalId: null,
      challengePoints: 0, votes: 0, counterSuccess: 0, counterOpportunities: 0,
      activityPoints: 0, activityByBucket: {}, revengeReady: false,
      revengeUsed: false, lastAttackerId: null, counterWindow: null, lastJoinAtMatchMs: 0,
    };
  }

  pickTeam(preferred) {
    if (preferred && this.teamPlayers(preferred).length < MAX_PER_TEAM) return preferred;
    if (preferred) return null; // explicit team full -> queue, never silently flip
    const red = this.teamPlayers('RED').length;
    const blue = this.teamPlayers('BLUE').length;
    if (red >= MAX_PER_TEAM && blue >= MAX_PER_TEAM) return null;
    return red <= blue ? 'RED' : 'BLUE';
  }

  join(user, preferredTeam = null) {
    const nowMs = this.syncClock();
    let player = this.players.get(user.id);
    if (player && player.active) {
      if (preferredTeam && preferredTeam !== player.team) return this.teamSelect(user, preferredTeam);
      return true; // already in arena; duplicate JOIN is a no-op
    }
    if (player && nowMs - player.lastJoinAtMatchMs < JOIN_COOLDOWN_SECONDS * 1000 && player.queued) {
      return false; // join spam cooldown (canonical 5s)
    }
    if (!player) {
      player = this.newPlayer(user, preferredTeam || 'RED');
      this.players.set(user.id, player);
    }
    player.username = user.username;
    player.lastJoinAtMatchMs = nowMs;
    const joinPhase = ['IDLE', 'CHALLENGE', 'JOIN'].includes(this.state);
    const team = joinPhase ? this.pickTeam(preferredTeam) : null;
    if (team && this.activePlayers().length < MAX_PLAYERS) {
      player.team = team; player.active = true; player.queued = false;
      this.reslot();
      this.addActivity(player, this.activityBucket());
      this.emit('PLAYER_COMMAND', 'PLAYER_JOIN', this.joinPayload(player));
      this.notice('player_joined', `${player.username} masuk tim ${team}!`, { user_id: player.user_id });
    } else {
      // Battle running or arena/team full: registry queue for next round.
      if (preferredTeam) player.team = preferredTeam;
      player.active = false; player.queued = true;
      this.emit('PLAYER_COMMAND', 'PLAYER_JOIN', this.joinPayload(player));
      this.notice('player_queued', `${player.username} antre untuk ronde berikut.`, { user_id: player.user_id });
    }
    this.emitScore();
    return true;
  }

  joinPayload(player) {
    return {
      user_id: player.user_id, username: player.username, team: player.team,
      active: player.active, queued: player.queued, slot: player.slot,
      rival_user_id: player.rivalId, round: this.round,
    };
  }

  teamSelect(user, team) {
    const player = this.players.get(user.id);
    if (!player || !player.active) return this.join(user, team);
    if (!['IDLE', 'CHALLENGE', 'JOIN'].includes(this.state)) {
      this.notice('team_locked', `${player.username}: tim terkunci selama battle.`, { user_id: player.user_id });
      return false;
    }
    if (player.team === team) return true;
    if (this.teamPlayers(team).length >= MAX_PER_TEAM) {
      this.notice('team_full', `Tim ${team} penuh (12).`, { user_id: player.user_id });
      return false;
    }
    player.team = team;
    this.reslot();
    this.emit('PLAYER_COMMAND', 'TEAM_SELECT', { user_id: player.user_id, username: player.username, team, slot: player.slot });
    this.emitScore();
    return true;
  }

  leave(userId, reason = 'left') {
    const player = this.players.get(userId);
    if (!player) return false;
    this.players.delete(userId);
    this.emit('PLAYER_COMMAND', 'PLAYER_LEAVE', { user_id: userId, username: player.username, reason });
    if (['CHALLENGE', 'JOIN', 'IDLE'].includes(this.state)) this.promoteQueued();
    this.reslot();
    this.emitScore();
    return true;
  }

  promoteQueued() {
    const queued = [...this.players.values()].filter((p) => p.queued)
      .sort((a, b) => a.joinSeq - b.joinSeq);
    for (const player of queued) {
      if (this.activePlayers().length >= MAX_PLAYERS) break;
      const team = this.pickTeam(player.team) || this.pickTeam(null);
      if (!team) break;
      player.team = team; player.active = true; player.queued = false;
      this.emit('PLAYER_COMMAND', 'PLAYER_JOIN', this.joinPayload(player));
    }
    this.reslot();
  }

  reslot() {
    for (const team of TEAMS) {
      this.teamPlayers(team).sort((a, b) => a.joinSeq - b.joinSeq)
        .forEach((p, i) => { p.slot = i; });
    }
  }

  pairRivals() {
    this.reslot();
    const reds = this.teamPlayers('RED').sort((a, b) => a.slot - b.slot);
    const blues = this.teamPlayers('BLUE').sort((a, b) => a.slot - b.slot);
    for (const p of this.activePlayers()) p.rivalId = null;
    const pairs = Math.min(reds.length, blues.length);
    for (let i = 0; i < pairs; i += 1) {
      reds[i].rivalId = blues[i].user_id;
      blues[i].rivalId = reds[i].user_id;
    }
    // Leftover players rival the first opponent (still personal, still named).
    for (const p of this.activePlayers()) {
      if (!p.rivalId) {
        const opp = p.team === 'RED' ? blues[0] : reds[0];
        p.rivalId = opp ? opp.user_id : null;
      }
    }
    const first = reds[0] && blues[0]
      ? `${reds[0].username} VS ${blues[0].username}` : '';
    this.notice('rivalry_paired', `Rivalry terkunci! ${first}`, { rivalry: this.rivalryPairs() });
  }

  rivalryPairs() {
    const pairs = [];
    const seen = new Set();
    for (const p of this.activePlayers()) {
      if (!p.rivalId || seen.has(p.user_id)) continue;
      const rival = this.players.get(p.rivalId);
      if (!rival || rival.rivalId !== p.user_id) continue; // mutual pairs only as lines
      seen.add(p.user_id); seen.add(rival.user_id);
      const red = p.team === 'RED' ? p : rival;
      const blue = p.team === 'RED' ? rival : p;
      pairs.push({
        red_user_id: red.user_id, red_username: red.username,
        blue_user_id: blue.user_id, blue_username: blue.username,
      });
    }
    return pairs;
  }

  // --- scoring ------------------------------------------------------------------
  activityBucket() {
    if (this.state === 'CHALLENGE' || this.state === 'JOIN' || this.state === 'IDLE') return 'EARLY';
    return ACTIVITY_CAPS[this.state] ? this.state : null;
  }

  addActivity(player, bucket) {
    if (!player || !bucket || !ACTIVITY_CAPS[bucket]) return false;
    const used = player.activityByBucket[bucket] || 0;
    if (used >= ACTIVITY_CAPS[bucket]) return false;
    player.activityByBucket[bucket] = used + 1;
    player.activityPoints += 1;
    return true;
  }

  computeScores() {
    const active = this.activePlayers();
    const maxVotes = active.reduce((m, p) => Math.max(m, p.votes), 0);
    const scores = new Map();
    for (const p of active) {
      const challenge = Math.min(100, (100 * p.challengePoints) / CHALLENGE_MAX_POINTS);
      const voting = (100 * p.votes) / Math.max(maxVotes, VOTE_DENOMINATOR_MIN);
      // docs/15 A-15.4 proposal: never targeted -> neutral 50, not 0.
      const counter = p.counterOpportunities === 0
        ? 50 : (100 * p.counterSuccess) / p.counterOpportunities;
      const activity = (100 * Math.min(p.activityPoints, ACTIVITY_MAX_POINTS)) / ACTIVITY_MAX_POINTS;
      const total = SCORE_WEIGHTS.challenge * challenge + SCORE_WEIGHTS.voting * voting +
        SCORE_WEIGHTS.counter * counter + SCORE_WEIGHTS.activity * activity;
      scores.set(p.user_id, { challenge, voting, counter, activity, total });
    }
    return scores;
  }

  leaderboard() {
    const scores = this.computeScores();
    return this.activePlayers()
      .map((p) => {
        const s = scores.get(p.user_id);
        return {
          user_id: p.user_id, username: p.username, team: p.team, slot: p.slot,
          rival_user_id: p.rivalId, total: round2(s.total),
          components: {
            challenge: round2(s.challenge), voting: round2(s.voting),
            counter: round2(s.counter), activity: round2(s.activity),
          },
          votes: p.votes, challenge_points: p.challengePoints,
          counter_success: p.counterSuccess, counter_opportunities: p.counterOpportunities,
          activity_points: p.activityPoints, revenge_ready: p.revengeReady,
          _joinSeq: p.joinSeq,
        };
      })
      .sort((a, b) => b.total - a.total || b.components.voting - a.components.voting ||
        b.components.counter - a.components.counter ||
        b.components.activity - a.components.activity || a._joinSeq - b._joinSeq)
      .map(({ _joinSeq, ...entry }, i) => ({ rank: i + 1, ...entry }));
  }

  teamScores() {
    const board = this.leaderboard();
    const out = {};
    for (const team of TEAMS) {
      const members = board.filter((e) => e.team === team);
      out[team] = members.length
        ? round2(members.reduce((sum, e) => sum + e.total, 0) / members.length) : 0;
    }
    return out;
  }

  emitScore() {
    this.emit('MATCH_STATE', 'SCORE_UPDATE', {
      match_id: `match_${this.round}`, round: this.round, state: this.state,
      entries: this.leaderboard(), team_scores: this.teamScores(),
      revenge_ready: this.activePlayers().filter((p) => p.revengeReady).map((p) => p.user_id),
      weights: { challenge: 30, voting: 30, counter: 25, activity: 15, gift: 0 },
    });
  }

  publishResult() {
    const entries = this.leaderboard();
    const teamScores = this.teamScores();
    const winner = entries[0] || null;
    let winningTeam = null;
    if (teamScores.RED !== teamScores.BLUE) winningTeam = teamScores.RED > teamScores.BLUE ? 'RED' : 'BLUE';
    else if (winner) winningTeam = winner.team;
    this.lastResult = {
      match_id: `match_${this.round}`, round: this.round,
      winner_user_id: winner ? winner.user_id : null,
      winner_username: winner ? winner.username : null,
      winning_team: winningTeam, team_scores: teamScores,
      entries, breakdown: entries,
    };
    this.emitScore();
    this.emit('MATCH_STATE', 'RESULT', this.lastResult);
    this.logger?.info('match_result', {
      round: this.round, winner: this.lastResult.winner_username, winning_team: winningTeam,
    });
  }

  snapshot() {
    const scores = this.computeScores();
    return {
      state: this.state,
      phase: this.state === 'MATCH' ? 'TROLL_BATTLE' : this.state,
      match_id: `match_${this.round}`, round: this.round,
      phase_duration_seconds: this.phaseDurationSeconds(),
      seconds_left: round2(this.phaseSecondsLeft() / this.speed), // wall-clock, for HUD
      phase_seconds_left: round2(this.phaseSecondsLeft()), // match seconds
      speed: this.speed,
      players: [...this.players.values()].sort((a, b) => a.joinSeq - b.joinSeq).map((p) => ({
        user_id: p.user_id, username: p.username, team: p.team, active: p.active,
        queued: p.queued, slot: p.slot, rival_user_id: p.rivalId, votes: p.votes,
        score: p.active ? round2(scores.get(p.user_id).total) : 0,
        revenge_ready: p.revengeReady,
      })),
      rivalry: this.rivalryPairs(),
      revenge_ready: this.activePlayers().filter((p) => p.revengeReady).map((p) => p.user_id),
      team_scores: this.teamScores(),
      like: { current: this.likeCurrent, target: LIKE_TARGET },
    };
  }

  notice(notice, message, extra = {}) {
    this.emit('SYSTEM', 'SYSTEM_NOTICE', { notice, message, round: this.round, state: this.state, ...extra });
  }

  // --- gameplay actions -----------------------------------------------------------
  nextPrank() {
    const prank = PRANKS[this.prankCursor % PRANKS.length];
    this.prankCursor += 1;
    return prank;
  }

  validPrank(arg) {
    if (!arg) return null;
    const id = String(arg).trim().toUpperCase();
    return PRANKS.includes(id) ? id : null;
  }

  // CHALLENGE placeholder mechanic (design TBD): tap race. Each TROLL in
  // CHALLENGE = +1 challenge point, cap CHALLENGE_MAX_POINTS. No prank fires.
  challengeTap(user) {
    if (this.state !== 'CHALLENGE') return false;
    let player = this.players.get(user.id);
    if (!player || !player.active) { this.join(user, null); player = this.players.get(user.id); }
    if (!player || !player.active) return false;
    player.challengePoints = Math.min(CHALLENGE_MAX_POINTS, player.challengePoints + 1);
    this.addActivity(player, 'EARLY');
    this.notice('challenge_tap', `${player.username} +1 challenge (${player.challengePoints})`,
      { user_id: player.user_id, challenge_points: player.challengePoints });
    this.emitScore();
    return true;
  }

  pickTarget(sourcePlayer) {
    if (sourcePlayer && sourcePlayer.rivalId) {
      const rival = this.players.get(sourcePlayer.rivalId);
      if (rival && rival.active) return rival;
    }
    const pool = this.activePlayers().filter((p) =>
      !sourcePlayer || (p.user_id !== sourcePlayer.user_id && p.team !== sourcePlayer.team));
    if (!pool.length) return null;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  applyPrankToTarget(target, sourceUser, prankId, { counterable = true } = {}) {
    target.counterOpportunities += counterable ? 1 : 0;
    target.revengeReady = true;
    target.lastAttackerId = sourceUser.id;
    if (counterable) {
      target.counterWindow = {
        untilMatchMs: this.syncClock() + COUNTER_WINDOW_SECONDS * 1000,
        attackerId: sourceUser.id, prankId,
      };
    }
  }

  counterWindowFields() {
    return {
      counter_window_seconds: COUNTER_WINDOW_SECONDS,
      counter_window_real_seconds: round2(COUNTER_WINDOW_SECONDS / this.speed),
    };
  }

  troll(user, prankArg = null) {
    if (this.state === 'CHALLENGE') return this.challengeTap(user);
    if (!BATTLE_PHASES.includes(this.state)) {
      this.notice('troll_rejected_phase', 'TROLL hanya saat battle!', { user_id: user.id });
      return false;
    }
    const nowMs = this.syncClock();
    const last = this.senderPrankAt.has(user.id) ? this.senderPrankAt.get(user.id) : -Infinity;
    if (nowMs - last < PRANK_COOLDOWN_SECONDS * 1000) {
      this.notice('prank_cooldown', `${user.username}: prank cooldown ${PRANK_COOLDOWN_SECONDS} dtk.`, { user_id: user.id });
      return false;
    }
    const source = this.players.get(user.id);
    const sourcePlayer = source && source.active ? source : null;
    const target = this.pickTarget(sourcePlayer);
    if (!target) { this.notice('no_target', 'Belum ada lawan di arena.', { user_id: user.id }); return false; }
    this.senderPrankAt.set(user.id, nowMs);
    const prankId = this.validPrank(prankArg) || this.nextPrank();
    this.applyPrankToTarget(target, user, prankId);
    if (sourcePlayer) this.addActivity(sourcePlayer, this.activityBucket());
    this.emit('PLAYER_COMMAND', 'PRANK_TRIGGER', {
      prank_id: prankId, source_user_id: user.id, source_username: user.username,
      target_user_id: target.user_id, target_username: target.username,
      duration_ms: 6000, ...this.counterWindowFields(),
    });
    this.emitScore();
    return true;
  }

  counter(user, prankArg = null) {
    const player = this.players.get(user.id);
    if (!player || !player.active) return false;
    this.addActivity(player, this.activityBucket()); // attempt counts (docs/15 5.5)
    const win = player.counterWindow;
    const open = BATTLE_PHASES.includes(this.state) && win && this.syncClock() <= win.untilMatchMs;
    if (!open) {
      player.counterWindow = null;
      this.notice('counter_failed', `${player.username} COUNTER... tapi window sudah tutup!`,
        { user_id: player.user_id });
      this.emitScore();
      return false;
    }
    player.counterWindow = null;
    player.counterSuccess += 1;
    const attacker = this.players.get(win.attackerId);
    const prankId = this.validPrank(prankArg) || this.nextPrank();
    if (attacker && attacker.active) {
      // Counter-back is not itself counterable (no infinite chain).
      attacker.revengeReady = true;
      attacker.lastAttackerId = player.user_id;
    }
    this.emit('PLAYER_COMMAND', 'COUNTER_TRIGGER', {
      prank_id: prankId, countered_prank_id: win.prankId,
      source_user_id: player.user_id, source_username: player.username,
      target_user_id: attacker ? attacker.user_id : win.attackerId,
      target_username: attacker ? attacker.username : win.attackerId,
      duration_ms: 6000,
    });
    this.notice('counter_success', `${player.username} COUNTER berhasil!`, { user_id: player.user_id });
    this.emitScore();
    return true;
  }

  revenge(user, prankArg = null) {
    const player = this.players.get(user.id);
    if (this.state !== 'REVENGE') {
      this.notice('revenge_rejected_phase', 'REVENGE hanya di fase REVENGE!', { user_id: user.id });
      return false;
    }
    if (!player || !player.active) return false;
    if (!player.revengeReady || player.revengeUsed) {
      this.notice('revenge_not_ready', `${player.username}: belum ada hak revenge.`, { user_id: player.user_id });
      return false;
    }
    let target = player.lastAttackerId ? this.players.get(player.lastAttackerId) : null;
    if (!target || !target.active || target.user_id === player.user_id) target = this.pickTarget(player);
    if (!target) return false;
    player.revengeUsed = true;
    player.revengeReady = false;
    const prankId = this.validPrank(prankArg) || this.nextPrank();
    this.applyPrankToTarget(target, user, prankId);
    this.addActivity(player, 'REVENGE');
    this.emit('PLAYER_COMMAND', 'REVENGE_TRIGGER', {
      prank_id: prankId, source_user_id: player.user_id, source_username: player.username,
      target_user_id: target.user_id, target_username: target.username,
      duration_ms: 6000, ...this.counterWindowFields(),
    });
    this.emitScore();
    return true;
  }

  vote(voter, targetUsername) {
    if (!VOTE_PHASES.includes(this.state)) {
      this.notice('vote_closed', 'Voting sudah ditutup, skor dibekukan.', { user_id: voter.id });
      return false;
    }
    const target = this.activePlayers()
      .find((p) => p.username.toLowerCase() === String(targetUsername || '').toLowerCase());
    if (!target) {
      this.notice('vote_target_not_found', `Vote gagal: ${targetUsername} tidak di arena.`, { user_id: voter.id });
      return false;
    }
    if (target.user_id === voter.id) {
      this.notice('vote_self_rejected', `${voter.username}: tidak bisa vote diri sendiri.`, { user_id: voter.id });
      return false;
    }
    // config/cooldowns.json: one active vote per viewer, revote replaces.
    const previousId = this.votesByVoter.get(voter.id);
    let replaced = false;
    if (previousId && previousId !== target.user_id) {
      const prev = this.players.get(previousId);
      if (prev) prev.votes = Math.max(0, prev.votes - 1);
      replaced = true;
    }
    if (previousId !== target.user_id) target.votes += 1;
    this.votesByVoter.set(voter.id, target.user_id);
    const voterPlayer = this.players.get(voter.id);
    if (voterPlayer && voterPlayer.active) this.addActivity(voterPlayer, 'VOTE');
    this.emit('COMMUNITY', 'VOTE_CAST', {
      voter_user_id: voter.id, voter_username: voter.username,
      target_user_id: target.user_id, target_username: target.username,
      target_votes: target.votes, total_votes: this.votesByVoter.size, replaced,
    });
    this.emitScore();
    return true;
  }

  // Gift = comedy intervention only. No score, no activity points, ever.
  gift(user, { tier, prankArg = null, giftLabel = null } = {}) {
    if (!tier || tier < 1 || tier > 4) return false;
    if (!BATTLE_PHASES.includes(this.state)) {
      this.notice('gift_rejected_phase', `Gift tier ${tier} dari ${user.username} ditahan: battle belum mulai.`,
        { user_id: user.id });
      return false;
    }
    const nowMs = this.syncClock();
    const key = `${user.id}:${tier}`;
    const cooldown = GIFT_TIER_COOLDOWN_SECONDS[tier] * 1000;
    const lastGift = this.senderGiftAt.has(key) ? this.senderGiftAt.get(key) : -Infinity;
    if (nowMs - lastGift < cooldown) {
      this.notice('gift_cooldown', `${user.username}: gift tier ${tier} cooldown.`, { user_id: user.id });
      return false;
    }
    const source = this.players.get(user.id);
    const sourcePlayer = source && source.active ? source : null;
    const opponentTeam = sourcePlayer
      ? (sourcePlayer.team === 'RED' ? 'BLUE' : 'RED')
      : TEAMS[Math.floor(this.rng() * TEAMS.length)];
    const teamTargets = this.teamPlayers(opponentTeam);
    if (!teamTargets.length) { this.notice('no_target', 'Belum ada target gift.', { user_id: user.id }); return false; }
    this.senderGiftAt.set(key, nowMs);
    const prankId = this.validPrank(prankArg) || GIFT_TIER_DEFAULT_PRANK[tier];
    let targets;
    if (tier >= 3) { // Major Sabotage / Ultimate Chaos: whole opponent team
      targets = teamTargets;
      for (const t of targets) this.applyPrankToTarget(t, user, prankId, { counterable: false });
    } else {
      const single = (sourcePlayer && this.pickTarget(sourcePlayer)) ||
        teamTargets[Math.floor(this.rng() * teamTargets.length)];
      targets = [single];
      this.applyPrankToTarget(single, user, prankId);
    }
    this.emit('GIFT', 'GIFT_EFFECT', {
      tier, prank_id: prankId, source_user_id: user.id, source_username: user.username,
      gift_label: giftLabel || `Gift tier ${tier}`,
      target_user_id: targets[0].user_id, target_username: targets[0].username,
      target_user_ids: targets.map((t) => t.user_id), target_team: opponentTeam,
      chaos: tier === 4, duration_ms: 6000,
      ...(tier < 3 ? this.counterWindowFields() : {}),
      // NOTE: deliberately no score field (docs/11 GIFT_EFFECT).
    });
    this.emitScore(); // revenge_ready flags changed; totals unchanged by gift
    return true;
  }

  addLikes(count) {
    const nowMs = this.syncClock();
    this.likeCurrent += Math.max(0, Math.floor(count) || 0);
    if (this.likeCurrent >= LIKE_TARGET) {
      if (nowMs >= this.likeCooldownUntilMatchMs) {
        this.likeCurrent = 0; // canonical: reset after trigger
        this.likeCooldownUntilMatchMs = nowMs + LIKE_COOLDOWN_SECONDS * 1000;
        const targets = this.activePlayers();
        for (const t of targets) { t.revengeReady = true; }
        this.emit('COMMUNITY', 'COMMUNITY_CHAOS', {
          trigger: 'like_meter', prank_id: 'FOAM_EXPLOSION', chaos: true,
          target_user_ids: targets.map((t) => t.user_id),
        });
        this.notice('community_chaos', '500 LIKE! COMMUNITY CHAOS!');
      } else {
        this.likeCurrent = LIKE_TARGET - 1; // hold just below trigger during cooldown
      }
    }
    this.emit('COMMUNITY', 'LIKE_METER', {
      current: this.likeCurrent, target: LIKE_TARGET,
      cooldown_seconds_left: round2(Math.max(0, (this.likeCooldownUntilMatchMs - nowMs) / 1000 / this.speed)),
    });
    return true;
  }
}

function round2(n) { return Math.round(n * 100) / 100; }

module.exports = { MatchEngine, NEXT_PHASE, ACTIVITY_CAPS };

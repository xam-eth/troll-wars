'use strict';
// TROLL WARS match engine — SINGLE SOURCE OF TRUTH for match logic.
//
// The bridge owns: state machine + phase timing (15/15/45/30/15/10),
// player registry (max 24 active, 12/team, overflow queue), personal
// rivalry pairing, scoring (Challenge 30 / Voting 30 / Counter 25 /
// Activity 15; gift NEVER adds win score), voting, counter window (5s),
// revenge rights (1x per REVENGE phase), gift tier targeting, like meter,
// TEBAK KATA KILAT challenge. Tunables come from config/*.json
// (bridge/src/config.js) with canonical constants as fallback.
// Godot is a renderer: it mirrors state/HUD timer from MATCH_STATE and
// draws prank/gift/vote/result visuals from protocol 1.0 events.
// Rationale + deviation from docs/03 section 4: bridge/src/constants.js.
//
// Time model: engine clock runs in "match milliseconds" = real elapsed *
// speed. TW_SPEED=20 makes a 130s match take 6.5s real (smoke tests);
// cooldowns/windows scale with it, so gameplay ratios never change.
// All durations in payloads: *_seconds = match seconds, *_real_seconds =
// wall-clock seconds Godot should animate with.
const { TEAMS } = require('./constants');
const { canonicalConfig } = require('./config');
const {
  VoteGuard, PrankShield, GiftGuard, NoticeThrottle, JoinGuard,
  sanitizeDisplayName, nameBase,
} = require('./antiabuse');
const {
  CHALLENGE_MAX_POINTS, normalizeAnswer, questionsForRound, pointsFor,
} = require('./challenge');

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
  constructor({ emit, logger, speed = 1, now = () => Date.now(), autoAdvance = true, rng = Math.random, config } = {}) {
    if (typeof emit !== 'function') throw new Error('MatchEngine requires emit(priority,type,payload)');
    this.emit = emit;
    this.logger = logger;
    this.speed = speed > 0 ? speed : 1;
    this.nowFn = now;
    this.autoAdvance = autoAdvance;
    this.rng = rng;
    // Config (config/*.json via bridge/src/config.js) is the source of
    // tunable values; canonical constants are the per-field fallback.
    this.config = config || canonicalConfig();
    this.challenge = null; // TEBAK KATA KILAT state, see startChallenge()
    this.challengeTimer = null;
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
    // Anti-abuse guards (docs/22, config/anti_abuse.json): soft mitigations
    // for vote farming, prank stacking, gift replay/chain ultimates, join
    // bursts, repeat notices, toxic/impersonating display names.
    const aa = this.config.antiAbuse;
    this.voteGuard = new VoteGuard(aa.vote);
    this.prankShield = new PrankShield(aa.prankShield);
    this.giftGuard = new GiftGuard(aa.gift);
    this.noticeThrottle = new NoticeThrottle(aa.notice);
    this.joinGuard = new JoinGuard(aa.join);
    this.counterOppsByPair = new Map(); // `${senderId}->${targetId}` -> count
    this.displayNameCache = new Map(); // user_id -> {display, flag}
  }

  // Screen-safe display name for any user (player or audience sender).
  displayName(user) {
    const cached = this.displayNameCache.get(user.id);
    if (cached && cached.raw === user.username) return cached;
    const { display, flag } = sanitizeDisplayName(
      user.username, this.config.antiAbuse.username);
    const entry = { raw: user.username, display, flag };
    this.displayNameCache.set(user.id, entry);
    return entry;
  }

  // --- clock ---------------------------------------------------------------
  syncClock() {
    const real = this.nowFn();
    this._matchMs += Math.max(0, real - this._lastRealMs) * this.speed;
    this._lastRealMs = real;
    return this._matchMs;
  }

  phaseDurationSeconds(state = this.state) { return this.config.phaseDurations[state] || 0; }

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
    if (this.challengeTimer) { clearTimeout(this.challengeTimer); this.challengeTimer = null; }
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
    if (state === 'CHALLENGE') {
      // Everyone already registered had their chance at the challenge;
      // players joining from JOIN onward are late joiners (docs/15 A-15.2).
      for (const p of this.players.values()) p.presentForChallenge = true;
      this.startChallenge();
    }
    if (state === 'JOIN') this.finishChallenge();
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
    this.voteGuard.reset();
    this.prankShield.reset();
    this.counterOppsByPair.clear();
    this.promoteQueued();
    this.reslot();
    this.notice('round_reset', `Ronde ${this.round} dimulai! Skor direset.`);
  }

  // --- registry ---------------------------------------------------------------
  activePlayers() { return [...this.players.values()].filter((p) => p.active); }
  teamPlayers(team) { return this.activePlayers().filter((p) => p.team === team); }

  newPlayer(user, team) {
    const { display, flag } = this.displayName(user);
    return {
      user_id: user.id, username: display, rawUsername: user.username,
      nameFlag: flag, team, active: false, queued: true,
      joinSeq: (this.joinSeq += 1), slot: -1, rivalId: null,
      challengePoints: 0, votes: 0, counterSuccess: 0, counterOpportunities: 0,
      activityPoints: 0, activityByBucket: {}, revengeReady: false,
      presentForChallenge: this.state === 'CHALLENGE' || this.state === 'IDLE',
      revengeUsed: false, lastAttackerId: null, counterWindow: null, lastJoinAtMatchMs: 0,
    };
  }

  pickTeam(preferred) {
    if (preferred && this.teamPlayers(preferred).length < this.config.maxPerTeam) return preferred;
    if (preferred) return null; // explicit team full -> queue, never silently flip
    const red = this.teamPlayers('RED').length;
    const blue = this.teamPlayers('BLUE').length;
    if (red >= this.config.maxPerTeam && blue >= this.config.maxPerTeam) return null;
    return red <= blue ? 'RED' : 'BLUE';
  }

  join(user, preferredTeam = null) {
    const nowMs = this.syncClock();
    let player = this.players.get(user.id);
    if (player && player.active) {
      if (preferredTeam && preferredTeam !== player.team) return this.teamSelect(user, preferredTeam);
      return true; // already in arena; duplicate JOIN is a no-op
    }
    if (player && nowMs - player.lastJoinAtMatchMs < this.config.cooldowns.join * 1000 && player.queued) {
      return false; // join spam cooldown (canonical 5s)
    }
    if (!player) {
      player = this.newPlayer(user, preferredTeam || 'RED');
      this.players.set(user.id, player);
    }
    const { display, flag } = this.displayName(user);
    player.username = display;
    player.rawUsername = user.username;
    player.nameFlag = flag;
    player.lastJoinAtMatchMs = nowMs;
    const joinPhase = ['IDLE', 'CHALLENGE', 'JOIN'].includes(this.state);
    let team = joinPhase ? this.pickTeam(preferredTeam) : null;
    if (team && this.activePlayers().length < this.config.maxPlayers) {
      // Anti-abuse: join burst / similar-name flood queues for next round
      // instead of filling the arena (soft: nobody is rejected outright).
      const verdict = this.joinGuard.decide({
        username: user.username, nowMs,
        activeBases: this.activePlayers().map((p) => nameBase(p.rawUsername)),
      });
      if (verdict === 'queue') team = null;
    }
    if (team && this.activePlayers().length < this.config.maxPlayers) {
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
      ...(player.nameFlag ? { name_flag: player.nameFlag } : {}),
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
    if (this.teamPlayers(team).length >= this.config.maxPerTeam) {
      this.notice('team_full', `Tim ${team} penuh (${this.config.maxPerTeam}).`, { user_id: player.user_id });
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
      if (this.activePlayers().length >= this.config.maxPlayers) break;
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
    return this.config.scoring.activityCaps[this.state] ? this.state : null;
  }

  addActivity(player, bucket) {
    const caps = this.config.scoring.activityCaps;
    if (!player || !bucket || !caps[bucket]) return false;
    const used = player.activityByBucket[bucket] || 0;
    if (used >= caps[bucket]) return false;
    player.activityByBucket[bucket] = used + 1;
    player.activityPoints += 1;
    return true;
  }

  computeScores() {
    const active = this.activePlayers();
    const maxVotes = active.reduce((m, p) => Math.max(m, p.votes), 0);
    const scores = new Map();
    for (const p of active) {
      // Late joiners (joined after CHALLENGE) get the config neutral
      // challenge component instead of a hard 0 when configured; players
      // who were present and scored 0 keep 0 (they had their chance).
      const challenge = p.challengePoints === 0 && !p.presentForChallenge
        ? this.config.scoring.lateJoinChallengePoints
        : Math.min(100, (100 * p.challengePoints) / CHALLENGE_MAX_POINTS);
      const voting = (100 * p.votes) /
        Math.max(maxVotes, this.config.scoring.voteDenominatorMin);
      // docs/15 A-15.4: never targeted -> neutral points, not 0 (config knob).
      const counter = p.counterOpportunities === 0
        ? this.config.scoring.counterNeutralPoints
        : (100 * p.counterSuccess) / p.counterOpportunities;
      const activityMax = this.config.scoring.activityMaxPoints;
      const activity = (100 * Math.min(p.activityPoints, activityMax)) / activityMax;
      const w = this.config.scoreWeights;
      const total = w.challenge * challenge + w.voting * voting +
        w.counter * counter + w.activity * activity;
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
          votes: round2(p.votes), challenge_points: p.challengePoints,
          ...(p.nameFlag ? { name_flag: p.nameFlag } : {}),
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
      weights: {
        challenge: round2(this.config.scoreWeights.challenge * 100),
        voting: round2(this.config.scoreWeights.voting * 100),
        counter: round2(this.config.scoreWeights.counter * 100),
        activity: round2(this.config.scoreWeights.activity * 100), gift: 0,
      },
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
        queued: p.queued, slot: p.slot, rival_user_id: p.rivalId, votes: round2(p.votes),
        ...(p.nameFlag ? { name_flag: p.nameFlag } : {}),
        score: p.active ? round2(scores.get(p.user_id).total) : 0,
        revenge_ready: p.revengeReady,
      })),
      rivalry: this.rivalryPairs(),
      revenge_ready: this.activePlayers().filter((p) => p.revengeReady).map((p) => p.user_id),
      team_scores: this.teamScores(),
      like: { current: this.likeCurrent, target: this.config.likeTarget },
      challenge: this.challengeSnapshot(),
    };
  }

  // Repeatable per-user notices are throttled (anti-abuse): spam commands
  // must not flood the screen/announcer with the same nag about one person.
  static THROTTLED_NOTICES = new Set([
    'prank_cooldown', 'gift_cooldown', 'gift_rejected_phase', 'counter_failed',
    'challenge_wrong', 'challenge_hint', 'challenge_already_scored',
    'troll_rejected_phase', 'revenge_not_ready', 'revenge_rejected_phase',
    'team_locked', 'team_full', 'no_target', 'vote_self_rejected',
    'vote_target_not_found', 'vote_closed',
  ]);

  notice(notice, message, extra = {}) {
    if (MatchEngine.THROTTLED_NOTICES.has(notice) &&
        !this.noticeThrottle.allow(notice, extra.user_id, this.syncClock())) {
      return false;
    }
    this.emit('SYSTEM', 'SYSTEM_NOTICE', { notice, message, round: this.round, state: this.state, ...extra });
    return true;
  }

  // --- gameplay actions -----------------------------------------------------------
  nextPrank() {
    const prank = this.config.pranks[this.prankCursor % this.config.pranks.length];
    this.prankCursor += 1;
    return prank;
  }

  validPrank(arg) {
    if (!arg) return null;
    const id = String(arg).trim().toUpperCase();
    return this.config.pranks.includes(id) ? id : null;
  }

  // --- CHALLENGE: TEBAK KATA KILAT (bridge/src/challenge.js) -------------
  // 3 clues per round, one per window (phase duration / questions).
  // Viewers type the answer word in chat; first correct per player per
  // round scores (speed+accuracy), wrong guesses get a short cooldown.
  startChallenge() {
    const count = this.config.challenge.questionsPerRound;
    this.challenge = {
      questions: questionsForRound(this.round, count, this.config.challenge.bank),
      index: 0,
      windowSeconds: this.phaseDurationSeconds('CHALLENGE') / count,
      questionStartMatchMs: this.phaseStartMatchMs,
      correctOrder: 0, // correct answers on current question
      scoredPlayerIds: new Set(),
      wrongAt: new Map(),
      winners: [], // [{user_id, username, word, points}] first per question
      finished: false,
    };
    this.announceChallengeQuestion();
    this.scheduleChallengeTimeout();
  }

  announceChallengeQuestion() {
    const q = this.challenge?.questions[this.challenge.index];
    if (!q) return;
    this.notice('challenge_question',
      `TEBAK KATA ${this.challenge.index + 1}/${this.challenge.questions.length}: ${q.clue} (${q.scrambled}) — ketik jawabannya di komen!`,
      { challenge: this.challengeSnapshot() });
  }

  scheduleChallengeTimeout() {
    if (this.challengeTimer) { clearTimeout(this.challengeTimer); this.challengeTimer = null; }
    if (!this.autoAdvance || !this.challenge || this.challenge.finished) return;
    const leftMatchMs = Math.max(0, this.challenge.questionStartMatchMs +
      this.challenge.windowSeconds * 1000 - this.syncClock());
    this.challengeTimer = setTimeout(() => this.expireChallengeQuestion(), leftMatchMs / this.speed);
    this.challengeTimer.unref?.();
  }

  // Lazy expiry too, so manual-clock tests and late answers stay correct.
  expireChallengeQuestion() {
    const ch = this.challenge;
    if (!ch || ch.finished || this.state !== 'CHALLENGE') return false;
    const nowMs = this.syncClock();
    let advanced = false;
    while (!ch.finished &&
        nowMs >= ch.questionStartMatchMs + ch.windowSeconds * 1000) {
      const q = ch.questions[ch.index];
      if (ch.correctOrder === 0) {
        this.notice('challenge_timeout',
          `Waktu habis! Jawabannya: ${q.word}.`, { word: q.word });
      }
      ch.index += 1;
      ch.correctOrder = 0;
      ch.questionStartMatchMs += ch.windowSeconds * 1000;
      advanced = true;
      if (ch.index >= ch.questions.length) { ch.finished = true; break; }
      this.announceChallengeQuestion();
    }
    if (advanced) this.scheduleChallengeTimeout();
    return advanced;
  }

  finishChallenge() {
    const ch = this.challenge;
    if (this.challengeTimer) { clearTimeout(this.challengeTimer); this.challengeTimer = null; }
    if (!ch || ch.finished && !ch.winners.length) return;
    if (ch.winners.length) {
      const names = ch.winners.map((w) => `${w.username} (${w.word} +${w.points})`).join(', ');
      this.notice('challenge_winners', `Pemenang TEBAK KATA: ${names}!`,
        { winners: ch.winners });
    }
    ch.finished = true;
  }

  challengeSnapshot() {
    const ch = this.challenge;
    if (!ch) return null;
    const q = ch.questions[Math.min(ch.index, ch.questions.length - 1)];
    return {
      mechanic: 'tebak_kata_kilat',
      index: Math.min(ch.index + 1, ch.questions.length),
      total: ch.questions.length,
      clue: ch.finished ? null : q.clue,
      scrambled: ch.finished ? null : q.scrambled,
      finished: ch.finished,
      winners: ch.winners,
    };
  }

  challengeAnswer(user, text) {
    if (this.state !== 'CHALLENGE' || !this.challenge) return false;
    this.expireChallengeQuestion();
    const ch = this.challenge;
    if (ch.finished) return false;
    const answer = normalizeAnswer(text);
    if (!answer) return false;
    let player = this.players.get(user.id);
    if (!player || !player.active) { this.join(user, null); player = this.players.get(user.id); }
    if (!player || !player.active) return false;
    const nowMs = this.syncClock();
    const q = ch.questions[ch.index];
    const lastWrong = ch.wrongAt.has(user.id) ? ch.wrongAt.get(user.id) : -Infinity;
    if (nowMs - lastWrong < this.config.challenge.wrongAnswerCooldownSeconds * 1000) {
      return false; // wrong-guess cooldown blocks all answers (anti brute-force)
    }
    if (answer !== q.word) {
      ch.wrongAt.set(user.id, nowMs);
      this.notice('challenge_wrong', `${player.username}: belum tepat, coba lagi!`,
        { user_id: player.user_id });
      return false;
    }
    if (ch.scoredPlayerIds.has(user.id)) {
      this.notice('challenge_already_scored',
        `${player.username} sudah dapat poin challenge ronde ini.`,
        { user_id: player.user_id });
      return false; // anti-spam: one scoring answer per player per round
    }
    const elapsed = (nowMs - ch.questionStartMatchMs) / 1000;
    const points = pointsFor(ch.correctOrder, elapsed, ch.windowSeconds);
    const first = ch.correctOrder === 0;
    ch.correctOrder += 1;
    ch.scoredPlayerIds.add(user.id);
    player.challengePoints = Math.min(CHALLENGE_MAX_POINTS, player.challengePoints + points);
    this.addActivity(player, 'EARLY');
    if (first) {
      ch.winners.push({
        user_id: player.user_id, username: player.username, word: q.word, points,
      });
    }
    this.notice('challenge_correct',
      `${player.username} BENAR: ${q.word}! +${points} poin challenge`,
      {
        user_id: player.user_id, username: player.username, word: q.word,
        points, first, challenge_points: player.challengePoints,
        challenge: this.challengeSnapshot(),
      });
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

  // Anti-abuse: a victim hit repeatedly in a short window gains a shield —
  // further pranks are visual-only (diminished duration, no new counter
  // opportunity, no revenge refresh) until it expires. Revenge bypasses
  // the shield (revenge tetap bisa) and the victim's own revenge right is
  // never removed by being shielded. Separately, one sender can create at
  // most N counter opportunities on the same target per match, so gift/
  // troll spam cannot dilute or farm the target's counter ratio.
  applyPrankToTarget(target, sourceUser, prankId,
    { counterable = true, bypassShield = false } = {}) {
    const nowMs = this.syncClock();
    const { shielded } = this.prankShield.registerHit(
      target.user_id, nowMs, { bypass: bypassShield });
    if (shielded) return { shielded: true, counterable: false };
    let effectiveCounterable = counterable;
    if (counterable && !bypassShield) {
      const pairKey = `${sourceUser.id}->${target.user_id}`;
      const used = this.counterOppsByPair.get(pairKey) || 0;
      if (used >= this.config.antiAbuse.counterOpportunity.maxPerSenderTargetPerMatch) {
        effectiveCounterable = false;
      } else {
        this.counterOppsByPair.set(pairKey, used + 1);
      }
    }
    target.counterOpportunities += effectiveCounterable ? 1 : 0;
    target.revengeReady = true;
    target.lastAttackerId = sourceUser.id;
    if (effectiveCounterable) {
      target.counterWindow = {
        untilMatchMs: nowMs + this.config.cooldowns.counterWindow * 1000,
        attackerId: sourceUser.id, prankId,
      };
    }
    return { shielded: false, counterable: effectiveCounterable };
  }

  prankDurationMs(prankId, shielded) {
    const base = (this.config.prankDurations[prankId] || 6) * 1000;
    return shielded
      ? Math.round(base * this.config.antiAbuse.prankShield.diminishedDurationFactor)
      : base;
  }

  counterWindowFields() {
    return {
      counter_window_seconds: this.config.cooldowns.counterWindow,
      counter_window_real_seconds: round2(this.config.cooldowns.counterWindow / this.speed),
    };
  }

  troll(user, prankArg = null) {
    if (this.state === 'CHALLENGE') {
      this.notice('challenge_hint', 'Fase CHALLENGE: ketik jawaban TEBAK KATA di komen, bukan TROLL!',
        { user_id: user.id });
      return false;
    }
    if (!BATTLE_PHASES.includes(this.state)) {
      this.notice('troll_rejected_phase', 'TROLL hanya saat battle!', { user_id: user.id });
      return false;
    }
    const nowMs = this.syncClock();
    const last = this.senderPrankAt.has(user.id) ? this.senderPrankAt.get(user.id) : -Infinity;
    if (nowMs - last < this.config.cooldowns.prank * 1000) {
      this.notice('prank_cooldown', `${user.username}: prank cooldown ${this.config.cooldowns.prank} dtk.`, { user_id: user.id });
      return false;
    }
    const source = this.players.get(user.id);
    const sourcePlayer = source && source.active ? source : null;
    const target = this.pickTarget(sourcePlayer);
    if (!target) { this.notice('no_target', 'Belum ada lawan di arena.', { user_id: user.id }); return false; }
    this.senderPrankAt.set(user.id, nowMs);
    const prankId = this.validPrank(prankArg) || this.nextPrank();
    const { shielded } = this.applyPrankToTarget(target, user, prankId);
    if (sourcePlayer) this.addActivity(sourcePlayer, this.activityBucket());
    this.emit('PLAYER_COMMAND', 'PRANK_TRIGGER', {
      prank_id: prankId, source_user_id: user.id,
      source_username: this.displayName(user).display,
      target_user_id: target.user_id, target_username: target.username,
      shielded, duration_ms: this.prankDurationMs(prankId, shielded),
      ...this.counterWindowFields(),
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
      duration_ms: (this.config.prankDurations[prankId] || 6) * 1000,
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
    // Revenge bypasses the victim shield: revenge tetap bisa.
    this.applyPrankToTarget(target, user, prankId, { bypassShield: true });
    this.addActivity(player, 'REVENGE');
    this.emit('PLAYER_COMMAND', 'REVENGE_TRIGGER', {
      prank_id: prankId, source_user_id: player.user_id, source_username: player.username,
      target_user_id: target.user_id, target_username: target.username,
      duration_ms: (this.config.prankDurations[prankId] || 6) * 1000, ...this.counterWindowFields(),
    });
    this.emitScore();
    return true;
  }

  vote(voter, targetUsername) {
    if (!VOTE_PHASES.includes(this.state)) {
      this.notice('vote_closed', 'Voting sudah ditutup, skor dibekukan.', { user_id: voter.id });
      return false;
    }
    const wanted = String(targetUsername || '').toLowerCase();
    const target = this.activePlayers().find((p) =>
      p.username.toLowerCase() === wanted ||
      (p.rawUsername || '').toLowerCase() === wanted);
    if (!target) {
      this.notice('vote_target_not_found', 'Vote gagal: target tidak di arena.', { user_id: voter.id });
      return false;
    }
    if (target.user_id === voter.id) {
      this.notice('vote_self_rejected',
        `${this.displayName(voter).display}: tidak bisa vote diri sendiri.`,
        { user_id: voter.id });
      return false;
    }
    // config/cooldowns.json: one active vote per viewer, revote replaces.
    // Anti-abuse (docs/22): burst / similar-name farming votes weigh less
    // and effective votes per target per window are capped; paced legit
    // voting always weighs 1. p.votes is therefore an effective-vote float.
    const previous = this.votesByVoter.get(voter.id);
    let replaced = false;
    if (previous && previous.targetId !== target.user_id) {
      const prev = this.players.get(previous.targetId);
      if (prev) prev.votes = Math.max(0, prev.votes - previous.weight);
      replaced = true;
    }
    let weight = previous && previous.targetId === target.user_id
      ? previous.weight : 0;
    if (!previous || previous.targetId !== target.user_id) {
      weight = this.voteGuard.weightFor({
        voterId: voter.id, username: voter.username,
        targetId: target.user_id, nowMs: this.syncClock(),
      });
      target.votes += weight;
    }
    this.votesByVoter.set(voter.id, { targetId: target.user_id, weight });
    const voterPlayer = this.players.get(voter.id);
    if (voterPlayer && voterPlayer.active) this.addActivity(voterPlayer, 'VOTE');
    this.emit('COMMUNITY', 'VOTE_CAST', {
      voter_user_id: voter.id, voter_username: this.displayName(voter).display,
      target_user_id: target.user_id, target_username: target.username,
      target_votes: round2(target.votes), vote_weight: weight,
      total_votes: this.votesByVoter.size, replaced,
    });
    this.emitScore();
    return true;
  }

  // Gift = comedy intervention only. No score, no activity points, ever.
  gift(user, { tier, prankArg = null, giftLabel = null, eventId = null } = {}) {
    if (!tier || tier < 1 || tier > 4) return false;
    if (!BATTLE_PHASES.includes(this.state)) {
      this.notice('gift_rejected_phase',
        `Gift tier ${tier} dari ${this.displayName(user).display} ditahan: battle belum mulai.`,
        { user_id: user.id });
      return false;
    }
    const nowMs = this.syncClock();
    const key = `${user.id}:${tier}`;
    const cooldown = this.config.cooldowns.giftTier[tier] * 1000;
    const lastGift = this.senderGiftAt.has(key) ? this.senderGiftAt.get(key) : -Infinity;
    if (nowMs - lastGift < cooldown) {
      this.notice('gift_cooldown',
        `${this.displayName(user).display}: gift tier ${tier} cooldown.`,
        { user_id: user.id });
      return false;
    }
    // Anti-abuse: replayed gift event_id is ignored; tier 3/4 also have an
    // arena-wide cooldown so ultimates cannot be chained by a whale team.
    const giftRejection = this.giftGuard.check({ eventId, tier, nowMs });
    if (giftRejection) {
      this.logger?.info('gift_rejected_antiabuse', {
        reason: giftRejection, tier, user_id: user.id,
      });
      this.notice('gift_cooldown',
        `${this.displayName(user).display}: gift tier ${tier} ditahan sebentar.`,
        { user_id: user.id });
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
    this.giftGuard.record({ eventId, tier, nowMs });
    const prankId = this.validPrank(prankArg) || this.config.giftTierDefaultPrank[tier];
    let targets;
    let shieldedTargets = [];
    if (tier >= 3) { // Major Sabotage / Ultimate Chaos: whole opponent team
      targets = teamTargets;
      for (const t of targets) {
        const res = this.applyPrankToTarget(t, user, prankId, { counterable: false });
        if (res.shielded) shieldedTargets.push(t.user_id);
      }
    } else {
      const single = (sourcePlayer && this.pickTarget(sourcePlayer)) ||
        teamTargets[Math.floor(this.rng() * teamTargets.length)];
      targets = [single];
      const res = this.applyPrankToTarget(single, user, prankId, {
        counterable: this.config.antiAbuse.gift.counterableTier12,
      });
      if (res.shielded) shieldedTargets = [single.user_id];
    }
    this.emit('GIFT', 'GIFT_EFFECT', {
      tier, prank_id: prankId, source_user_id: user.id,
      source_username: this.displayName(user).display,
      shielded_target_user_ids: shieldedTargets,
      gift_label: giftLabel || `Gift tier ${tier}`,
      target_user_id: targets[0].user_id, target_username: targets[0].username,
      target_user_ids: targets.map((t) => t.user_id), target_team: opponentTeam,
      chaos: tier === 4,
      duration_ms: this.prankDurationMs(prankId, shieldedTargets.length === targets.length),
      ...(tier < 3 && this.config.antiAbuse.gift.counterableTier12
        ? this.counterWindowFields() : {}),
      // NOTE: deliberately no score field (docs/11 GIFT_EFFECT).
    });
    this.emitScore(); // revenge_ready flags changed; totals unchanged by gift
    return true;
  }

  addLikes(count) {
    const nowMs = this.syncClock();
    this.likeCurrent += Math.max(0, Math.floor(count) || 0);
    if (this.likeCurrent >= this.config.likeTarget) {
      if (nowMs >= this.likeCooldownUntilMatchMs) {
        this.likeCurrent = 0; // canonical: reset after trigger
        this.likeCooldownUntilMatchMs = nowMs + this.config.cooldowns.likeCooldown * 1000;
        const targets = this.activePlayers();
        for (const t of targets) { t.revengeReady = true; }
        this.emit('COMMUNITY', 'COMMUNITY_CHAOS', {
          trigger: 'like_meter', prank_id: 'FOAM_EXPLOSION', chaos: true,
          target_user_ids: targets.map((t) => t.user_id),
        });
        this.notice('community_chaos', `${this.config.likeTarget} LIKE! COMMUNITY CHAOS!`);
      } else {
        this.likeCurrent = this.config.likeTarget - 1; // hold just below trigger during cooldown
      }
    }
    this.emit('COMMUNITY', 'LIKE_METER', {
      current: this.likeCurrent, target: this.config.likeTarget,
      cooldown_seconds_left: round2(Math.max(0, (this.likeCooldownUntilMatchMs - nowMs) / 1000 / this.speed)),
    });
    return true;
  }
}

function round2(n) { return Math.round(n * 100) / 100; }

module.exports = { MatchEngine, NEXT_PHASE, ACTIVITY_CAPS };

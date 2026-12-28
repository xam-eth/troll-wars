'use strict';
// Game WebSocket server for Godot: ws://127.0.0.1:8765, protocol 1.0 (docs/11).
// One active Godot session; HELLO -> WELCOME + MATCH_STATE snapshot;
// heartbeat PING/PONG; outbound game events flow through the priority queue.
const { WebSocketServer, WebSocket } = require('ws');
const { EventEmitter } = require('node:events');
const { makeMessage, validateEnvelope, newEventId } = require('./protocol');
const { BRIDGE_HOST, BRIDGE_PORT } = require('./constants');

const GODOT_TO_BRIDGE = ['HELLO', 'PING', 'PONG', 'ACK', 'ERROR', 'MATCH_STATE', 'SCORE_UPDATE', 'RESULT'];

class GameWebSocketServer extends EventEmitter {
  constructor({ host = BRIDGE_HOST, port = BRIDGE_PORT, logger, queue,
    heartbeatMs = 10000, helloTimeoutMs = 10000, getTikFinityStatus = () => 'disconnected',
    getBattleSnapshot = null } = {}) {
    super();
    this.host = host;
    this.port = port;
    this.logger = logger;
    this.queue = queue;
    this.heartbeatMs = heartbeatMs;
    this.helloTimeoutMs = helloTimeoutMs;
    this.getTikFinityStatus = getTikFinityStatus;
    // Duel 5 Jalur roster snapshot (pipeline -> battle.js); null in legacy
    // mode, where WELCOME/MATCH_STATE still carry battle_players: [] so
    // Godot can read the field unconditionally (additive, protocol 1.0).
    this.getBattleSnapshot = getBattleSnapshot;
    this.wss = null;
    this.session = null; // { ws, session_id, ready, lastPongAt, helloTimer }
    this.heartbeatTimer = null;
    this.matchState = { state: 'IDLE', match_id: 'match_skeleton' };
  }

  listen() {
    return new Promise((resolve, reject) => {
      this.wss = new WebSocketServer({ host: this.host, port: this.port, maxPayload: 65536 });
      this.wss.once('error', reject);
      this.wss.on('listening', () => {
        this.port = this.wss.address().port;
        this.logger?.info('bridge_listening', { url: `ws://${this.host}:${this.port}`, protocol_version: '1.0' });
        resolve(this.port);
      });
      this.wss.on('connection', (ws) => this.onConnection(ws));
    });
  }

  // MatchEngine is the source of truth; keep the reconnect snapshot current.
  setMatchState(payload) {
    if (payload && typeof payload.state === 'string') this.matchState = { ...payload };
  }

  isGodotConnected() { return Boolean(this.session && this.session.ready && this.session.ws.readyState === WebSocket.OPEN); }

  onConnection(ws) {
    if (this.session && this.session.ws.readyState === WebSocket.OPEN) {
      // Docs/11 section 3: never two sessions receiving game events.
      this.sendRaw(ws, makeMessage('ERROR', { code: 'STATE_REJECTED', message: 'another Godot session is active' }));
      ws.close(1013, 'session already active');
      this.logger?.warn('godot_second_session_rejected', {});
      return;
    }
    const session = { ws, session_id: null, ready: false, lastPongAt: Date.now(), helloTimer: null };
    this.session = session;
    session.helloTimer = setTimeout(() => {
      if (!session.ready) {
        this.logger?.warn('godot_hello_timeout', {});
        ws.close(1008, 'HELLO timeout');
      }
    }, this.helloTimeoutMs);
    session.helloTimer.unref?.();

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        this.logger?.warn('godot_binary_frame_ignored', { bytes: data.length });
        return;
      }
      this.onMessage(session, data.toString('utf8'));
    });
    ws.on('error', (err) => this.logger?.warn('godot_socket_error', { error: String(err && err.message) }));
    ws.on('close', () => {
      clearTimeout(session.helloTimer);
      if (this.session === session) {
        this.session = null;
        this.stopHeartbeat();
        this.logger?.info('godot_disconnected', { session_id: session.session_id });
        this.emit('godotDisconnected');
      }
    });
  }

  onMessage(session, text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch {
      this.logger?.warn('godot_invalid_json', {});
      return;
    }
    const verdict = validateEnvelope(parsed);
    if (!verdict.ok) {
      this.sendError(session.ws, verdict.code, verdict.reason, verdict.event_id);
      if (verdict.code === 'UNSUPPORTED_PROTOCOL_VERSION') session.ws.close(1008, 'unsupported protocol_version');
      return;
    }
    const msg = verdict.message;
    if (!GODOT_TO_BRIDGE.includes(msg.event_type)) {
      this.sendError(session.ws, 'UNKNOWN_EVENT_TYPE', `${msg.event_type} is not a Godot-to-Bridge type`, msg.event_id);
      return;
    }
    if (!session.ready && msg.event_type !== 'HELLO') {
      this.sendError(session.ws, 'HANDSHAKE_REQUIRED', 'send HELLO first', msg.event_id);
      return;
    }
    switch (msg.event_type) {
      case 'HELLO': this.onHello(session, msg); break;
      case 'PING':
        this.sendRaw(session.ws, makeMessage('PONG', { in_reply_to: msg.event_id, server_time: new Date().toISOString() }));
        break;
      case 'PONG': session.lastPongAt = Date.now(); break;
      case 'ACK': this.logger?.debug('godot_ack', { in_reply_to: msg.payload.in_reply_to, status: msg.payload.status }); break;
      case 'ERROR': this.logger?.warn('godot_error', { code: msg.payload.code, in_reply_to: msg.payload.in_reply_to }); break;
      case 'MATCH_STATE':
        if (typeof msg.payload.state === 'string') {
          this.matchState = { state: msg.payload.state, match_id: msg.payload.match_id || this.matchState.match_id };
          this.logger?.info('godot_match_state', { state: this.matchState.state });
        }
        break;
      case 'SCORE_UPDATE': case 'RESULT':
        // Legacy Godot->Bridge reports (docs/11): accepted + logged; the
        // bridge MatchEngine remains the scoring source of truth.
        this.logger?.info('godot_report', { event_type: msg.event_type, match_id: msg.payload.match_id || null });
        break;
      default: this.logger?.info('godot_message', { event_type: msg.event_type });
    }
    this.emit('message', msg);
  }

  onHello(session, msg) {
    if (msg.payload.client !== 'godot') {
      this.sendError(session.ws, 'INVALID_PAYLOAD', 'payload.client must be "godot"', msg.event_id);
      session.ws.close(1008, 'invalid client');
      return;
    }
    clearTimeout(session.helloTimer);
    session.session_id = newEventId('sess');
    session.ready = true;
    session.lastPongAt = Date.now();
    const battle = this.battleSnapshotFields();
    this.sendRaw(session.ws, makeMessage('WELCOME', {
      session_id: session.session_id,
      server: 'troll-wars-bridge',
      server_version: '0.1.0',
      server_time: new Date().toISOString(),
      tikfinity_status: this.getTikFinityStatus(),
      ...battle,
    }));
    this.sendRaw(session.ws, makeMessage('MATCH_STATE', {
      ...this.matchState,
      tikfinity_status: this.getTikFinityStatus(),
      ...battle,
    }));
    this.logger?.info('godot_handshake_complete', {
      session_id: session.session_id, client_version: msg.payload.client_version || null,
    });
    this.startHeartbeat();
    this.pumpQueue();
    this.emit('godotConnected', session.session_id);
  }

  // battle_players (+ battle_like/battle_waitlist in battle mode) for the
  // handshake snapshot. A throwing callback must never break HELLO.
  battleSnapshotFields() {
    try {
      const snap = this.getBattleSnapshot ? this.getBattleSnapshot() : null;
      if (snap && Array.isArray(snap.battle_players)) {
        const fields = { battle_players: snap.battle_players };
        if (snap.battle_like) fields.battle_like = snap.battle_like;
        if (snap.battle_waitlist !== undefined) fields.battle_waitlist = snap.battle_waitlist;
        return fields;
      }
    } catch (err) {
      this.logger?.warn('battle_snapshot_failed', { error: String(err && err.message) });
    }
    return { battle_players: [] };
  }

  // Enqueue a game event for Godot; delivered now if a session is ready,
  // otherwise held in the queue within its 30s TTL (docs/11 section 3).
  enqueue(priority, eventType, payload, eventId = newEventId()) {
    const message = makeMessage(eventType, payload, eventId);
    const result = this.queue.enqueue({ event_id: eventId, priority, message });
    if (!result.accepted) {
      this.logger?.warn('queue_rejected', { event_type: eventType, reason: result.reason });
      return result;
    }
    this.pumpQueue();
    return result;
  }

  pumpQueue() {
    if (!this.isGodotConnected()) return;
    let item;
    while ((item = this.queue.dequeue()) !== null) {
      this.sendRaw(this.session.ws, item.message);
      this.logger?.debug('event_sent_to_godot', { event_type: item.message.event_type, event_id: item.event_id });
    }
  }

  startHeartbeat() {
    this.stopHeartbeat();
    if (!this.heartbeatMs) return;
    this.heartbeatTimer = setInterval(() => {
      if (!this.isGodotConnected()) return;
      if (Date.now() - this.session.lastPongAt > this.heartbeatMs * 2 + 1000) {
        this.logger?.warn('godot_heartbeat_timeout', {});
        this.session.ws.close(1001, 'heartbeat timeout');
        return;
      }
      this.sendRaw(this.session.ws, makeMessage('PING', { server_time: new Date().toISOString() }));
    }, this.heartbeatMs);
    this.heartbeatTimer.unref?.();
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
  }

  sendError(ws, code, message, inReplyTo) {
    const payload = { code, message };
    if (inReplyTo) payload.in_reply_to = inReplyTo;
    this.sendRaw(ws, makeMessage('ERROR', payload));
  }

  sendRaw(ws, message) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }

  close() {
    this.stopHeartbeat();
    return new Promise((resolve) => {
      if (this.session) { try { this.session.ws.close(); } catch { /* noop */ } this.session = null; }
      if (!this.wss) return resolve();
      this.wss.close(() => resolve());
    });
  }
}

module.exports = { GameWebSocketServer };

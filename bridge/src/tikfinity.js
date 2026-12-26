'use strict';
// TikFinity Desktop Event API client.
// Endpoint ws://127.0.0.1:21213/ is COMMUNITY-VERIFIED, OFFICIALLY
// UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION on Sean's PC (docs/10).
// No credentials are sent; auth requirements are UNVERIFIED.
// Connection failure is a normal state (TikFinity may not be running yet):
// reconnect with exponential backoff 1,2,4,8,15s + jitter, never crash.
const WebSocket = require('ws');
const { TIKFINITY_URL } = require('./constants');

class TikFinityConnector {
  constructor({ url = TIKFINITY_URL, logger, onMessage, onStatus } = {}) {
    this.url = url;
    this.logger = logger;
    this.onMessage = onMessage || (() => {});
    this.onStatus = onStatus || (() => {});
    this.state = 'disconnected'; // disconnected | connecting | connected
    this.attempts = 0;
    this.ws = null;
    this.timer = null;
    this.stopped = true;
  }

  getStatus() { return { state: this.state, attempts: this.attempts, url: this.url }; }

  setState(state) {
    this.state = state;
    this.onStatus(this.getStatus());
  }

  connect() {
    this.stopped = false;
    this.openSocket();
  }

  openSocket() {
    if (this.stopped) return;
    this.setState('connecting');
    let ws;
    try {
      ws = new WebSocket(this.url);
    } catch (err) {
      this.logger?.warn('tikfinity_connect_threw', { error: String(err && err.message) });
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.on('open', () => {
      this.attempts = 0;
      this.setState('connected');
      this.logger?.info('tikfinity_connected', { url: this.url, unverified: true });
    });
    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        this.logger?.warn('tikfinity_binary_frame_ignored', { bytes: data.length });
        return;
      }
      try {
        this.onMessage(data.toString('utf8'));
      } catch (err) {
        this.logger?.error('tikfinity_message_handler_error', { error: String(err && err.message) });
      }
    });
    ws.on('error', (err) => {
      this.logger?.warn('tikfinity_socket_error', { error: String(err && err.message) });
    });
    ws.on('close', () => {
      if (this.ws === ws) this.ws = null;
      this.setState('disconnected');
      this.scheduleReconnect();
    });
  }

  scheduleReconnect() {
    if (this.stopped || this.timer) return;
    const base = Math.min(15000, 1000 * 2 ** this.attempts);
    const delay = base + Math.floor(Math.random() * 500);
    this.attempts += 1;
    this.logger?.info('tikfinity_reconnect_scheduled', { delay_ms: delay, attempt: this.attempts });
    this.timer = setTimeout(() => { this.timer = null; this.openSocket(); }, delay);
    this.timer.unref?.();
  }

  disconnect() {
    this.stopped = true;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (this.ws) { try { this.ws.close(); } catch { /* already closed */ } this.ws = null; }
    this.setState('disconnected');
  }
}

module.exports = { TikFinityConnector };

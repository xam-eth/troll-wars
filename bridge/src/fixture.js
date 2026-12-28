'use strict';
// Fixture recorder + replay for TikFinity payloads (docs/10 Phase 0).
//
// The TikFinity schema is UNVERIFIED: the only way to learn the real field
// names is to record raw messages on Sean's PC during a LIVE test. Every
// raw message is appended to bridge/fixtures/raw/tikfinity-<timestamp>.
// private.jsonl as one JSON line {received_at, raw}. Identity values are
// sanitized BEFORE anything touches disk (recursive: username/nickname/
// uniqueId/userId/user_id/id become consistent anonymous stand-ins with a
// short salted hash, avatar/profile/token/cookie values are redacted,
// URLs are removed), so the file Sean sends to Kit carries the schema
// without carrying his viewers' identities. The file is still named
// .private.jsonl and gitignored: treat it as private, never commit it.
//
// Replay feeds a .jsonl fixture back through normalizeRaw -> pipeline so
// a recorded session (or the hand-made example) can be re-run against
// Godot without going LIVE again.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { normalizeRaw } = require('./normalizer');

const DEFAULT_FIXTURE_DIR = path.join(__dirname, '..', 'fixtures', 'raw');
const EXAMPLE_FIXTURE_PATH = path.join(__dirname, '..', 'fixtures', 'battle-example.jsonl');

// Keys whose VALUES identify a person: replaced by a consistent stand-in
// (same original value -> same stand-in inside one recording, so joins
// from the same viewer still line up). Matched case-insensitively, exact
// key name only for `id` so giftId/gift_id schema evidence survives.
const IDENTITY_KEYS = new Set([
  'username', 'nickname', 'uniqueid', 'userid', 'user_id', 'id',
  'displayname', 'display_name',
]);
// Keys whose values are secrets or profile media: fully redacted. Any key
// CONTAINING one of these words counts (profilePictureUrl, avatarUrl...).
const REDACT_KEY_PARTS = ['avatar', 'profile', 'token', 'cookie', 'password', 'secret', 'authorization'];
const URL_PATTERN = /https?:\/\/[^\s"'<>]+/gi;

function createSanitizer() {
  const salt = crypto.randomBytes(16).toString('hex'); // per recording, never stored
  const standIns = new Map(); // original value -> stand-in
  function standIn(value, key) {
    const original = String(value);
    if (!standIns.has(original)) {
      const hash = crypto.createHash('sha256').update(`${salt}:${original}`)
        .digest('hex').slice(0, 8);
      const isName = ['username', 'nickname', 'displayname', 'display_name']
        .includes(String(key).toLowerCase());
      standIns.set(original, isName ? `PenontonAnon_${hash}` : `anon_id_${hash}`);
    }
    return standIns.get(original);
  }
  function sanitize(value, key = '') {
    const lowerKey = String(key).toLowerCase();
    if (REDACT_KEY_PARTS.some((part) => lowerKey.includes(part))) return '[REDACTED]';
    if (IDENTITY_KEYS.has(lowerKey) && value !== null && value !== undefined && value !== '') {
      // Nested object under an identity key (e.g. user: {...} is handled by
      // recursion; a scalar identity becomes a stand-in).
      if (typeof value !== 'object') return standIn(value, key);
    }
    if (typeof value === 'string') return value.replace(URL_PATTERN, '[URL_REMOVED]');
    if (Array.isArray(value)) return value.map((item) => sanitize(item, key));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = sanitize(v, k);
      return out;
    }
    return value;
  }
  return sanitize;
}

// One-shot sanitization (fresh stand-ins) for tests and ad-hoc use.
function sanitizeValue(value) {
  return createSanitizer()(value);
}

class FixtureRecorder {
  constructor({ dir = DEFAULT_FIXTURE_DIR, logger, now = () => new Date() } = {}) {
    this.dir = dir;
    this.logger = logger;
    this.now = now;
    this.sanitize = createSanitizer();
    const stamp = this.now().toISOString().replace(/[:.]/g, '-');
    this.filePath = path.join(dir, `tikfinity-${stamp}.private.jsonl`);
    this.count = 0;
    this.failed = false;
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, '', { flag: 'a' });
      this.logger?.info('fixture_recording_started', {
        file: this.filePath,
        note: 'file privat, sudah tersanitasi, jangan di-commit',
      });
    } catch (err) {
      this.failed = true;
      this.logger?.error('fixture_recorder_failed', { error: String(err && err.message) });
    }
  }

  // Record one raw TikFinity text frame. Never throws into the pipeline:
  // a disk error disables recording, the game keeps running.
  record(rawText) {
    if (this.failed) return false;
    let raw;
    try {
      raw = this.sanitize(JSON.parse(rawText));
    } catch {
      // Not JSON: keep the string evidence, URLs still stripped. Identity
      // inside a non-JSON frame cannot be reliably scrubbed; the file
      // stays private/gitignored for exactly this reason.
      raw = String(rawText).replace(URL_PATTERN, '[URL_REMOVED]').slice(0, 10000);
    }
    try {
      fs.appendFileSync(this.filePath,
        `${JSON.stringify({ received_at: this.now().toISOString(), raw })}\n`);
      this.count += 1;
      return true;
    } catch (err) {
      this.failed = true;
      this.logger?.error('fixture_record_failed', { error: String(err && err.message) });
      return false;
    }
  }

  close() {
    this.logger?.info('fixture_recording_finished', { file: this.filePath, messages: this.count });
    return { filePath: this.filePath, count: this.count };
  }
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Replay a .jsonl fixture: each line is {received_at, raw} (recorder
// format) or a bare raw payload object/string. Lines flagged
// {"_example":true} (hand-made example header) and blank lines are
// skipped; invalid JSON lines are counted, never fatal. Every raw payload
// goes through the same normalizeRaw -> pipeline path as live TikFinity.
// Delay between lines: delayMs / speed (default 250ms at speed 1).
async function replayFixture({
  filePath, pipeline, speed = 1, delayMs = 250, logger, isCancelled = () => false,
} = {}) {
  const summary = {
    file: filePath, lines: 0, played: 0, dropped: 0, skippedExample: 0, invalid: 0,
  };
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  summary.lines = lines.length;
  const gapMs = speed > 0 ? delayMs / speed : delayMs;
  logger?.info('fixture_replay_started', { file: filePath, lines: lines.length, speed, gap_ms: gapMs });
  for (let i = 0; i < lines.length; i += 1) {
    if (isCancelled()) break;
    let parsed;
    try {
      parsed = JSON.parse(lines[i]);
    } catch {
      summary.invalid += 1;
      continue;
    }
    if (parsed && typeof parsed === 'object' && parsed._example === true) {
      summary.skippedExample += 1;
      continue;
    }
    const raw = (parsed && typeof parsed === 'object' && 'raw' in parsed) ? parsed.raw : parsed;
    const rawText = typeof raw === 'string' ? raw : JSON.stringify(raw);
    const result = normalizeRaw(rawText);
    if (!result.ok) {
      summary.dropped += 1;
      logger?.warn('fixture_replay_event_dropped', { reason: result.reason, line: i + 1 });
    } else {
      pipeline.handleNormalized(result.event);
      summary.played += 1;
    }
    if (gapMs > 0 && i < lines.length - 1) await sleep(gapMs);
  }
  logger?.info('fixture_replay_finished', { ...summary });
  return summary;
}

module.exports = {
  FixtureRecorder, replayFixture, sanitizeValue, createSanitizer,
  DEFAULT_FIXTURE_DIR, EXAMPLE_FIXTURE_PATH,
};

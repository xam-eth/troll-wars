'use strict';
// TikFinity -> normalized event (docs/12).
//
// UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION:
// Only the envelope { event: string, data: object } and the event names
// chat/gift/subscribe are community-observed. Every field name probed below
// inside `data` is a BEST-EFFORT GUESS, not a proven schema. They must be
// replaced by the exact fields from sanitized fixtures recorded on Sean's PC
// (docs/10 Phase 0, docs/12 section 4) before any LIVE use. Unknown or
// malformed payloads are dropped with a reason; this module never throws and
// never invents a user identity.
const { newEventId } = require('./protocol');

const KNOWN_EVENTS = ['chat', 'gift', 'like', 'follow', 'share', 'subscribe', 'room_user'];

// UNVERIFIED candidate field paths, probed in order. First hit wins.
const USER_ID_PATHS = [['userId'], ['uniqueId'], ['user_id'], ['user', 'id'], ['user', 'userId'], ['user', 'uniqueId']];
const USERNAME_PATHS = [['nickname'], ['username'], ['uniqueId'], ['user', 'nickname'], ['user', 'username'], ['user', 'uniqueId']];
const TEXT_PATHS = [['comment'], ['text'], ['message'], ['content']];
const GIFT_KEY_PATHS = [['giftId'], ['gift_id'], ['giftName'], ['gift_name'], ['gift', 'id'], ['gift', 'name']];
const GIFT_LABEL_PATHS = [['giftName'], ['gift_name'], ['gift', 'name']];
const COUNT_PATHS = [['repeatCount'], ['count'], ['likeCount'], ['amount']];

function probe(data, paths) {
  for (const path of paths) {
    let cur = data;
    for (const key of path) {
      if (!cur || typeof cur !== 'object') { cur = undefined; break; }
      cur = cur[key];
    }
    if (cur !== undefined && cur !== null && cur !== '') return cur;
  }
  return undefined;
}

function cleanLabel(value) {
  return String(value).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64);
}

// rawText -> { ok:true, event } | { ok:false, reason }
function normalizeRaw(rawText, receivedAt = new Date().toISOString()) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'not_object' };
  if (typeof parsed.event !== 'string' || parsed.event === '') return { ok: false, reason: 'missing_event' };
  if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) return { ok: false, reason: 'missing_data' };
  const type = parsed.event.toLowerCase();
  if (!KNOWN_EVENTS.includes(type)) return { ok: false, reason: 'unknown_event', event_name: parsed.event };
  const data = parsed.data;

  const rawId = probe(data, USER_ID_PATHS);
  const rawName = probe(data, USERNAME_PATHS);
  // Like may be aggregate/anonymous (docs/12 3.3/9): identity optional there.
  if (rawId === undefined && type !== 'like') return { ok: false, reason: 'missing_user_identity' };
  const user = rawId === undefined
    ? { id: 'anonymous', username: 'anonymous' }
    : { id: String(rawId), username: cleanLabel(rawName ?? rawId) || String(rawId) };

  const out = {};
  if (type === 'chat') {
    const text = probe(data, TEXT_PATHS);
    if (typeof text !== 'string' || text.trim() === '') return { ok: false, reason: 'missing_field:text' };
    out.text = text.slice(0, 500);
  } else if (type === 'gift') {
    const giftKey = probe(data, GIFT_KEY_PATHS);
    if (giftKey === undefined) return { ok: false, reason: 'missing_field:gift_key' };
    out.gift_key = String(giftKey);
    const label = probe(data, GIFT_LABEL_PATHS);
    if (label !== undefined) out.gift_label = cleanLabel(label);
    const count = probe(data, COUNT_PATHS);
    if (typeof count === 'number' && Number.isFinite(count) && count > 0) out.count = count;
  } else if (type === 'like') {
    const count = probe(data, COUNT_PATHS);
    out.count = (typeof count === 'number' && Number.isFinite(count) && count > 0) ? count : 1;
  }
  // follow/share/subscribe: identity is the payload (docs/12 3.4-3.6).

  return {
    ok: true,
    event: {
      event_id: newEventId('evt'),
      source: 'tikfinity',
      type,
      received_at: receivedAt,
      user,
      data: out,
      unverified_fields: true, // until fixtures prove the source fields
    },
  };
}

module.exports = { normalizeRaw, KNOWN_EVENTS };

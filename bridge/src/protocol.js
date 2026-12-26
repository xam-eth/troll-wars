'use strict';
// Envelope protocol_version "1.0" (docs/11 sections 2, 5.1, 5.2).
const crypto = require('node:crypto');
const { PROTOCOL_VERSION, MESSAGE_TYPES } = require('./constants');

function newEventId(prefix = 'evt') {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

function makeMessage(eventType, payload = {}, eventId = newEventId()) {
  return {
    protocol_version: PROTOCOL_VERSION,
    event_id: eventId,
    event_type: eventType,
    timestamp: new Date().toISOString(),
    payload,
  };
}

// Returns { ok:true, message } or { ok:false, code, reason, event_id? }.
function validateEnvelope(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, code: 'INVALID_ENVELOPE', reason: 'not_object' };
  }
  const eventId = typeof parsed.event_id === 'string' ? parsed.event_id : undefined;
  if (parsed.protocol_version !== PROTOCOL_VERSION) {
    return { ok: false, code: 'UNSUPPORTED_PROTOCOL_VERSION', reason: 'protocol_version_mismatch', event_id: eventId };
  }
  if (!eventId) return { ok: false, code: 'INVALID_ENVELOPE', reason: 'missing_event_id' };
  if (typeof parsed.event_type !== 'string' || !MESSAGE_TYPES.includes(parsed.event_type)) {
    return { ok: false, code: 'UNKNOWN_EVENT_TYPE', reason: 'unknown_event_type', event_id: eventId };
  }
  if (typeof parsed.timestamp !== 'string') {
    return { ok: false, code: 'INVALID_ENVELOPE', reason: 'missing_timestamp', event_id: eventId };
  }
  if (!parsed.payload || typeof parsed.payload !== 'object' || Array.isArray(parsed.payload)) {
    return { ok: false, code: 'INVALID_ENVELOPE', reason: 'payload_not_object', event_id: eventId };
  }
  return { ok: true, message: parsed };
}

module.exports = { makeMessage, validateEnvelope, newEventId };

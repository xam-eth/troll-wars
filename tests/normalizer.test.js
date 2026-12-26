'use strict';
// TikFinity payload fields are UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION.
// These tests pin the defensive behavior (drop, never crash, never invent a
// user), not a claim about the real TikFinity schema.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeRaw } = require('../bridge/src/normalizer');
const { parseCommand } = require('../bridge/src/pipeline');

test('normalizer: malformed payloads drop with reasons, never throw', () => {
  assert.equal(normalizeRaw('not json').reason, 'invalid_json');
  assert.equal(normalizeRaw('[]').reason, 'not_object');
  assert.equal(normalizeRaw('{}').reason, 'missing_event');
  assert.equal(normalizeRaw('{"event":"chat"}').reason, 'missing_data');
  assert.equal(normalizeRaw('{"event":"something_new","data":{}}').reason, 'unknown_event');
  assert.equal(normalizeRaw('{"event":"chat","data":{"comment":"JOIN"}}').reason, 'missing_user_identity');
});

test('normalizer: best-effort chat/gift/like extraction is labeled unverified', () => {
  const chat = normalizeRaw(JSON.stringify({
    event: 'chat', data: { userId: 42, nickname: 'Besti', comment: 'JOIN' },
  }));
  assert.equal(chat.ok, true);
  assert.equal(chat.event.type, 'chat');
  assert.equal(chat.event.user.id, '42'); // numeric id normalized to string
  assert.equal(chat.event.data.text, 'JOIN');
  assert.equal(chat.event.unverified_fields, true);

  const gift = normalizeRaw(JSON.stringify({
    event: 'gift', data: { uniqueId: 'sultan', giftName: 'Whatever', repeatCount: 3 },
  }));
  assert.equal(gift.ok, true);
  assert.equal(gift.event.data.count, 3);

  const like = normalizeRaw(JSON.stringify({ event: 'like', data: { count: 25 } }));
  assert.equal(like.ok, true);
  assert.equal(like.event.data.count, 25);
});

test('command parser: canonical commands, case-insensitive, optional !', () => {
  assert.deepEqual(parseCommand('JOIN'), { command: 'JOIN', arg: null });
  assert.deepEqual(parseCommand('!troll'), { command: 'TROLL', arg: null });
  assert.deepEqual(parseCommand('  Blue '), { command: 'BLUE', arg: null });
  assert.deepEqual(parseCommand('VOTE BestiMerah'), { command: 'VOTE', arg: 'BestiMerah' });
  assert.equal(parseCommand('JOINING'), null);
  assert.equal(parseCommand('halo semua'), null);
  assert.equal(parseCommand(''), null);
});

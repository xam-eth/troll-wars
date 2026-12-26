'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventQueue } = require('../bridge/src/queue');

function item(id, priority) {
  return { event_id: id, priority, message: { event_id: id, event_type: 'X' } };
}

test('queue: priority order SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC, FIFO inside priority', () => {
  const q = new EventQueue({});
  q.enqueue(item('cosmetic1', 'COSMETIC'));
  q.enqueue(item('community1', 'COMMUNITY'));
  q.enqueue(item('cmd1', 'PLAYER_COMMAND'));
  q.enqueue(item('gift1', 'GIFT'));
  q.enqueue(item('gift2', 'GIFT'));
  q.enqueue(item('state1', 'MATCH_STATE'));
  q.enqueue(item('system1', 'SYSTEM'));
  const order = [];
  let it;
  while ((it = q.dequeue()) !== null) order.push(it.event_id);
  assert.deepEqual(order, ['system1', 'state1', 'gift1', 'gift2', 'cmd1', 'community1', 'cosmetic1']);
});

test('queue: TTL 30s expiry drops stale items instead of delivering late', () => {
  let now = 1000000;
  const q = new EventQueue({ ttlMs: 30000, now: () => now });
  q.enqueue(item('fresh', 'GIFT'));
  now += 30001;
  assert.equal(q.dequeue(), null);
  assert.equal(q.getStats().droppedExpired, 1);
  q.enqueue(item('still-fresh', 'GIFT'));
  now += 29999;
  assert.equal(q.dequeue().event_id, 'still-fresh');
});

test('queue: duplicate event_id is rejected, even after dequeue', () => {
  const q = new EventQueue({});
  assert.equal(q.enqueue(item('dup', 'GIFT')).accepted, true);
  assert.deepEqual(q.enqueue(item('dup', 'GIFT')), { accepted: false, reason: 'duplicate_event_id' });
  q.dequeue();
  assert.equal(q.enqueue(item('dup', 'SYSTEM')).accepted, false);
  assert.equal(q.getStats().droppedDuplicate, 2);
});

test('queue: capacity 500; SYSTEM evicts lowest priority instead of being blocked', () => {
  const q = new EventQueue({ maxSize: 3 });
  q.enqueue(item('c1', 'COSMETIC'));
  q.enqueue(item('c2', 'COSMETIC'));
  q.enqueue(item('c3', 'COSMETIC'));
  assert.deepEqual(q.enqueue(item('c4', 'COSMETIC')), { accepted: false, reason: 'queue_full' });
  assert.equal(q.enqueue(item('sys', 'SYSTEM')).accepted, true);
  assert.equal(q.size(), 3);
  assert.equal(q.dequeue().event_id, 'sys');
  assert.equal(q.getStats().evicted, 1);
});

test('queue: unknown priority rejected', () => {
  const q = new EventQueue({});
  assert.deepEqual(q.enqueue(item('x', 'URGENT')), { accepted: false, reason: 'unknown_priority' });
});

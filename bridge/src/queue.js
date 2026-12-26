'use strict';
// Priority queue toward Godot (docs/09 6.8, docs/16):
// max 500, TTL 30s, SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC,
// FIFO inside one priority, dedup by event_id (docs/11 5.6).
const { PRIORITIES, QUEUE_MAX, QUEUE_TTL_MS } = require('./constants');

class EventQueue {
  constructor({ maxSize = QUEUE_MAX, ttlMs = QUEUE_TTL_MS, now = () => Date.now() } = {}) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
    this.now = now; // injectable clock for tests; TTL uses enqueue time
    this.items = []; // { event_id, priority, rank, seq, enqueued_at, message }
    this.seen = new Set(); // event_ids accepted (queued or already dequeued)
    this.seq = 0;
    this.stats = { enqueued: 0, dequeued: 0, droppedFull: 0, droppedExpired: 0, droppedDuplicate: 0, evicted: 0 };
  }

  size() { return this.items.length; }

  enqueue({ event_id, priority, message }) {
    const rank = PRIORITIES.indexOf(priority);
    if (rank === -1) return { accepted: false, reason: 'unknown_priority' };
    if (!event_id || typeof event_id !== 'string') return { accepted: false, reason: 'missing_event_id' };
    if (this.seen.has(event_id)) {
      this.stats.droppedDuplicate += 1;
      return { accepted: false, reason: 'duplicate_event_id' };
    }
    this.purgeExpired();
    if (this.items.length >= this.maxSize) {
      // A higher-priority arrival evicts the lowest-priority, oldest item;
      // SYSTEM is therefore never blocked by a COSMETIC flood (docs/09 6.8).
      let victim = -1;
      for (let i = 0; i < this.items.length; i += 1) {
        if (this.items[i].rank > rank &&
            (victim === -1 || this.items[i].rank > this.items[victim].rank ||
             (this.items[i].rank === this.items[victim].rank && this.items[i].seq < this.items[victim].seq))) {
          victim = i;
        }
      }
      if (victim === -1) {
        this.stats.droppedFull += 1;
        return { accepted: false, reason: 'queue_full' };
      }
      this.items.splice(victim, 1);
      this.stats.evicted += 1;
    }
    this.items.push({ event_id, priority, rank, seq: this.seq += 1, enqueued_at: this.now(), message });
    this.seen.add(event_id);
    if (this.seen.size > 10000) { // bound dedup memory on long LIVE sessions
      const it = this.seen.values();
      for (let i = 0; i < 2000; i += 1) this.seen.delete(it.next().value);
    }
    this.stats.enqueued += 1;
    return { accepted: true };
  }

  purgeExpired(nowMs = this.now()) {
    const before = this.items.length;
    this.items = this.items.filter((item) => nowMs - item.enqueued_at <= this.ttlMs);
    const dropped = before - this.items.length;
    this.stats.droppedExpired += dropped;
    return dropped;
  }

  dequeue() {
    this.purgeExpired();
    if (this.items.length === 0) return null;
    let best = 0;
    for (let i = 1; i < this.items.length; i += 1) {
      const a = this.items[i];
      const b = this.items[best];
      if (a.rank < b.rank || (a.rank === b.rank && a.seq < b.seq)) best = i;
    }
    const [item] = this.items.splice(best, 1);
    this.stats.dequeued += 1;
    return item;
  }

  peek() {
    this.purgeExpired();
    if (this.items.length === 0) return null;
    return [...this.items].sort((a, b) => a.rank - b.rank || a.seq - b.seq)[0];
  }

  clear() { this.items = []; }
  getStats() { return { ...this.stats, size: this.items.length }; }
}

module.exports = { EventQueue };

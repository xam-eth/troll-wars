'use strict';
// Simulator: scripted normalized events so Godot can be exercised without
// TikFinity. These are OUR invented test viewers, clearly labeled sim_*;
// they are not TikFinity payloads and prove nothing about its schema.

function simUser(n, name) { return { id: `sim_user_${n}`, username: name }; }

function buildSimulatedEvents() {
  const players = [
    simUser(1, 'BestiMerah'), simUser(2, 'RivalBiru'), simUser(3, 'KakTroll'),
    simUser(4, 'PenontonSetia'), simUser(5, 'SultanGift'), simUser(6, 'TimHore'),
  ];
  const events = [];
  const push = (type, user, data) => events.push({
    source: 'simulator', type, received_at: new Date().toISOString(), user, data,
  });
  // JOINs with explicit teams so both sides fill.
  push('chat', players[0], { text: 'RED' });
  push('chat', players[1], { text: 'BLUE' });
  push('chat', players[2], { text: '!join' });
  push('chat', players[3], { text: 'JOIN' });
  push('chat', players[4], { text: 'BLUE' });
  push('chat', players[5], { text: 'RED' });
  // Battle commands.
  push('chat', players[0], { text: 'TROLL' });
  push('chat', players[1], { text: 'COUNTER' });
  push('chat', players[2], { text: 'TROLL' });
  // Gifts tier 1-4 (simulated tier, bypasses unverified gift mapping).
  for (let tier = 1; tier <= 4; tier += 1) {
    push('gift', players[4], {
      gift_key: `SIMULATED_TIER_${tier}`, gift_label: `Simulated tier ${tier} gift`,
      simulated_tier: tier, count: 1,
    });
  }
  // Likes: partial meter, then enough to trigger Community Chaos (500).
  push('like', players[3], { count: 120 });
  push('like', players[5], { count: 400 });
  push('chat', players[1], { text: 'REVENGE' });
  push('chat', players[3], { text: `VOTE ${players[0].username}` });
  return events;
}

// Plays the script through the pipeline with a delay between events.
// Returns a cancel function.
function runSimulator(pipeline, { delayMs = 700, logger, onDone } = {}) {
  const events = buildSimulatedEvents();
  let index = 0;
  let timer = null;
  let cancelled = false;
  logger?.info('simulator_started', { events: events.length, delay_ms: delayMs });
  const step = () => {
    if (cancelled) return;
    if (index >= events.length) {
      logger?.info('simulator_finished', { events: events.length });
      if (onDone) onDone();
      return;
    }
    pipeline.handleNormalized(events[index]);
    index += 1;
    timer = setTimeout(step, delayMs);
    timer.unref?.();
  };
  step();
  return () => { cancelled = true; if (timer) clearTimeout(timer); };
}

module.exports = { buildSimulatedEvents, runSimulator };

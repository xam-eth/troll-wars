'use strict';
// CLI entry. Usage:
//   node src/index.js                      bridge + TikFinity client (UNVERIFIED)
//   node src/index.js --simulate           also play simulator events when Godot connects
//   node src/index.js --simulate --no-tikfinity
//   node src/index.js --battle             Duel 5 Jalur LIVE mode (main mode)
//   node src/index.js --simulate --battle  Duel 5 Jalur simulator (no TikFinity needed
//                                          when combined with --no-tikfinity)
//   node src/index.js --battle --record-fixtures
//                                          record sanitized raw TikFinity frames to
//                                          fixtures/raw/*.private.jsonl (gitignored)
//   node src/index.js --battle --replay-fixture=fixtures/battle-example.jsonl
//                                          [--replay-speed=4] replay a fixture when
//                                          Godot connects (TikFinity off unless
//                                          --tikfinity is given explicitly)
// Env: TW_BRIDGE_HOST, TW_BRIDGE_PORT, TW_TIKFINITY_URL, TW_LOG_LEVEL (docs/09 4),
// TW_CONFIG_DIR (default ../../config; config/*.json, canonical fallback),
// TW_SPEED (match speed multiplier, smoke tests), TW_SIM_SPEED (simulator,
// defaults to TW_SPEED; keep both equal so script and phases stay in sync),
// TW_RECORD_FIXTURES=1 (same as --record-fixtures).
const { createBridge } = require('./bridge');
const { createLogger } = require('./logger');

async function main() {
  const args = process.argv.slice(2);
  const simulate = args.includes('--simulate');
  const battle = args.includes('--battle');
  const recordFixtures = args.includes('--record-fixtures')
    || ['1', 'true'].includes(String(process.env.TW_RECORD_FIXTURES || '').toLowerCase());
  // --replay-fixture=<path> or --replay-fixture <path>; last one wins so
  // `npm run replay -- --replay-fixture=...` overrides the script default.
  let replayFixturePath = null;
  let replaySpeed = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('--replay-fixture=')) replayFixturePath = args[i].slice('--replay-fixture='.length);
    else if (args[i] === '--replay-fixture' && args[i + 1]) replayFixturePath = args[i += 1];
    else if (args[i].startsWith('--replay-speed=')) replaySpeed = Number(args[i].slice('--replay-speed='.length));
    else if (args[i] === '--replay-speed' && args[i + 1]) replaySpeed = Number(args[i += 1]);
  }
  if (replaySpeed !== null && !(Number.isFinite(replaySpeed) && replaySpeed > 0)) {
    console.error(JSON.stringify({ level: 'error', message: 'invalid --replay-speed', value: replaySpeed }));
    process.exit(1);
  }
  // Replay is an offline event source: TikFinity stays off unless forced,
  // so recorded and live events never mix in one test.
  const tikfinity = args.includes('--tikfinity')
    || (!args.includes('--no-tikfinity') && !replayFixturePath);
  const port = Number(process.env.TW_BRIDGE_PORT || 8765);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(JSON.stringify({ level: 'error', message: 'invalid TW_BRIDGE_PORT', value: process.env.TW_BRIDGE_PORT }));
    process.exit(1);
  }
  const parseSpeed = (name) => {
    const value = Number(process.env[name] || 0);
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const speed = parseSpeed('TW_SPEED') || 1;
  const simSpeed = parseSpeed('TW_SIM_SPEED');
  const logger = createLogger({ level: process.env.TW_LOG_LEVEL || 'info' });
  const bridge = createBridge({
    host: process.env.TW_BRIDGE_HOST || '127.0.0.1',
    port,
    logger,
    simulate,
    battle,
    recordFixtures,
    replayFixture: replayFixturePath,
    replaySpeed,
    tikfinity,
    tikfinityUrl: process.env.TW_TIKFINITY_URL || undefined,
    speed, simSpeed, configDir: process.env.TW_CONFIG_DIR || undefined,
  });
  await bridge.start();
  logger.info('bridge_ready', {
    node: process.version, simulate, battle, tikfinity, speed, sim_speed: simSpeed || speed,
    record_fixtures: recordFixtures, replay_fixture: replayFixturePath,
    hint: replayFixturePath
      ? 'start Godot now; fixture replay plays on connect'
      : (simulate ? 'start Godot now; simulator plays on connect' : 'waiting for Godot HELLO'),
  });
  const shutdown = async (signal) => {
    logger.info('bridge_shutting_down', { signal });
    await bridge.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(JSON.stringify({
    level: 'error', message: 'bridge_startup_failed',
    error: String(err && err.message),
    hint: 'port 8765 may already be in use by another bridge instance',
  }));
  process.exit(1);
});

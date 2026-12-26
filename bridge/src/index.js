'use strict';
// CLI entry. Usage:
//   node src/index.js                      bridge + TikFinity client (UNVERIFIED)
//   node src/index.js --simulate           also play simulator events when Godot connects
//   node src/index.js --simulate --no-tikfinity
// Env: TW_BRIDGE_HOST, TW_BRIDGE_PORT, TW_TIKFINITY_URL, TW_LOG_LEVEL (docs/09 4).
const { createBridge } = require('./bridge');
const { createLogger } = require('./logger');

async function main() {
  const args = process.argv.slice(2);
  const simulate = args.includes('--simulate');
  const tikfinity = !args.includes('--no-tikfinity');
  const port = Number(process.env.TW_BRIDGE_PORT || 8765);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(JSON.stringify({ level: 'error', message: 'invalid TW_BRIDGE_PORT', value: process.env.TW_BRIDGE_PORT }));
    process.exit(1);
  }
  const logger = createLogger({ level: process.env.TW_LOG_LEVEL || 'info' });
  const bridge = createBridge({
    host: process.env.TW_BRIDGE_HOST || '127.0.0.1',
    port,
    logger,
    simulate,
    tikfinity,
    tikfinityUrl: process.env.TW_TIKFINITY_URL || undefined,
  });
  await bridge.start();
  logger.info('bridge_ready', {
    node: process.version, simulate, tikfinity,
    hint: simulate ? 'start Godot now; simulator plays on connect' : 'waiting for Godot HELLO',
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

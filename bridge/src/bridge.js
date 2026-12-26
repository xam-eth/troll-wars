'use strict';
// Assembles queue + Godot server + pipeline + TikFinity client (docs/09 7).
const { EventQueue } = require('./queue');
const { GameWebSocketServer } = require('./server');
const { Pipeline } = require('./pipeline');
const { TikFinityConnector } = require('./tikfinity');
const { normalizeRaw } = require('./normalizer');
const { runSimulator } = require('./simulator');
const { createLogger } = require('./logger');
const { BRIDGE_HOST, BRIDGE_PORT, TIKFINITY_URL } = require('./constants');
const { loadConfig } = require('./config');

function createBridge({
  host = BRIDGE_HOST, port = BRIDGE_PORT, logger = createLogger({}),
  heartbeatMs = 10000, simulate = false, simulateDelayMs = null,
  tikfinity = true, tikfinityUrl = TIKFINITY_URL,
  speed = 1, simSpeed = null, autostart = true, config = null, configDir = undefined,
} = {}) {
  const cfg = config || loadConfig({ dir: configDir, logger: logger.child('config') });
  const queue = new EventQueue({ maxSize: cfg.queue.maxSize, ttlMs: cfg.queue.ttlMs });
  let tikfinityStatus = tikfinity ? 'connecting' : 'disconnected';
  const server = new GameWebSocketServer({
    host, port, logger: logger.child('server'), queue, heartbeatMs,
    getTikFinityStatus: () => tikfinityStatus,
  });
  const pipeline = new Pipeline({ server, logger: logger.child('pipeline'), speed, config: cfg });

  let connector = null;
  if (tikfinity) {
    connector = new TikFinityConnector({
      url: tikfinityUrl,
      logger: logger.child('tikfinity'),
      onStatus: (status) => {
        tikfinityStatus = status.state;
        if (server.isGodotConnected()) {
          server.enqueue('SYSTEM', 'SYSTEM_NOTICE', {
            notice: `tikfinity_${status.state}`, tikfinity_status: status.state,
          });
        }
      },
      onMessage: (rawText) => {
        const result = normalizeRaw(rawText);
        if (!result.ok) {
          // Malformed/unknown TikFinity payload: log + drop, never crash.
          logger.warn('tikfinity_event_dropped', { reason: result.reason, event_name: result.event_name || null });
          return;
        }
        pipeline.handleNormalized(result.event);
      },
    });
  }

  let cancelSimulator = null;
  let simulatorRan = false;
  // Match cycle starts when Godot first connects, so simulator offsets and
  // engine phases share the same t0. Engine keeps cycling across reconnects.
  server.on('godotConnected', () => {
    if (autostart) pipeline.startMatch();
    if (!simulate || simulatorRan) return;
    simulatorRan = true;
    cancelSimulator = runSimulator(pipeline, {
      speed: simSpeed || speed,
      delayMs: simulateDelayMs || undefined,
      logger: logger.child('simulator'),
    });
  });

  return {
    queue, server, pipeline, connector, config: cfg,
    async start() {
      const boundPort = await server.listen();
      if (connector) connector.connect();
      logger.info('bridge_started', {
        godot_url: `ws://${host}:${boundPort}`, simulate, tikfinity,
        tikfinity_url: tikfinity ? tikfinityUrl : null, tikfinity_unverified: true,
      });
      return boundPort;
    },
    async close() {
      if (cancelSimulator) cancelSimulator();
      pipeline.stop();
      if (connector) connector.disconnect();
      await server.close();
    },
  };
}

module.exports = { createBridge };

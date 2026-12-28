'use strict';
// Assembles queue + Godot server + pipeline + TikFinity client (docs/09 7).
const { EventQueue } = require('./queue');
const { GameWebSocketServer } = require('./server');
const { Pipeline } = require('./pipeline');
const { TikFinityConnector } = require('./tikfinity');
const { normalizeRaw } = require('./normalizer');
const { runSimulator, runBattleSimulator } = require('./simulator');
const { FixtureRecorder, replayFixture } = require('./fixture');
const { createLogger } = require('./logger');
const { BRIDGE_HOST, BRIDGE_PORT, TIKFINITY_URL } = require('./constants');
const { loadConfig } = require('./config');

function createBridge({
  host = BRIDGE_HOST, port = BRIDGE_PORT, logger = createLogger({}),
  heartbeatMs = 10000, simulate = false, simulateDelayMs = null,
  tikfinity = true, tikfinityUrl = TIKFINITY_URL,
  speed = 1, simSpeed = null, autostart = true, config = null, configDir = undefined,
  // Duel 5 Jalur: battle mode pipeline, sanitized raw-fixture recording,
  // and fixture replay (path string or {path, speed, delayMs}).
  battle = false, recordFixtures = false, fixtureDir = undefined,
  replayFixture: replayFixtureOption = null, replaySpeed = null,
} = {}) {
  const cfg = config || loadConfig({ dir: configDir, logger: logger.child('config') });
  const queue = new EventQueue({ maxSize: cfg.queue.maxSize, ttlMs: cfg.queue.ttlMs });
  let tikfinityStatus = tikfinity ? 'connecting' : 'disconnected';
  let pipeline = null; // assigned below; snapshot callback reads it lazily
  const server = new GameWebSocketServer({
    host, port, logger: logger.child('server'), queue, heartbeatMs,
    getTikFinityStatus: () => tikfinityStatus,
    getBattleSnapshot: () => (pipeline ? pipeline.getBattleSnapshot() : null),
  });
  pipeline = new Pipeline({
    server, logger: logger.child('pipeline'), speed, config: cfg, battle,
    getTikFinityStatus: () => tikfinityStatus,
  });
  if (battle) {
    server.setMatchState({ state: 'IDLE', match_id: 'battle_5_lane', mode: 'battle' });
  }
  const recorder = recordFixtures
    ? new FixtureRecorder({ dir: fixtureDir, logger: logger.child('fixture') })
    : null;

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
        // Record EVERY raw frame first (sanitized on disk), even ones the
        // normalizer will drop: dropped shapes are schema evidence too.
        if (recorder) recorder.record(rawText);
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
  let replayRan = false;
  let replayCancelled = false;
  let replayPromise = null;
  const replayConfig = typeof replayFixtureOption === 'string'
    ? { path: replayFixtureOption } : replayFixtureOption;
  // Match cycle starts when Godot first connects, so simulator offsets and
  // engine phases share the same t0. Engine keeps cycling across reconnects.
  // Simulator/replay also wait for Godot so no event dies in the queue TTL.
  server.on('godotConnected', () => {
    if (autostart) pipeline.startMatch();
    if (replayConfig && replayConfig.path && !replayRan) {
      replayRan = true;
      replayPromise = replayFixture({
        filePath: replayConfig.path,
        pipeline,
        speed: replayConfig.speed || replaySpeed || 1,
        delayMs: replayConfig.delayMs ?? 250,
        logger: logger.child('fixture'),
        isCancelled: () => replayCancelled,
      }).catch((err) => {
        logger.error('fixture_replay_failed', {
          file: replayConfig.path, error: String(err && err.message),
        });
        return null;
      });
      return; // replay wins over simulator: one event source at a time
    }
    if (!simulate || simulatorRan) return;
    simulatorRan = true;
    const run = battle ? runBattleSimulator : runSimulator;
    cancelSimulator = run(pipeline, {
      speed: simSpeed || speed,
      delayMs: simulateDelayMs || undefined,
      logger: logger.child('simulator'),
    });
  });

  return {
    queue, server, pipeline, connector, config: cfg, recorder,
    battle: pipeline.battleRegistry || null,
    get replayPromise() { return replayPromise; },
    async start() {
      const boundPort = await server.listen();
      if (connector) connector.connect();
      logger.info('bridge_started', {
        godot_url: `ws://${host}:${boundPort}`, simulate, tikfinity, battle,
        tikfinity_url: tikfinity ? tikfinityUrl : null, tikfinity_unverified: true,
        record_fixtures: recorder ? recorder.filePath : null,
        replay_fixture: replayConfig ? replayConfig.path : null,
      });
      return boundPort;
    },
    async close() {
      if (cancelSimulator) cancelSimulator();
      replayCancelled = true;
      if (recorder) recorder.close();
      pipeline.stop();
      if (connector) connector.disconnect();
      await server.close();
    },
  };
}

module.exports = { createBridge };

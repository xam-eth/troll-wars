'use strict';
// Structured logger: one JSON line per record (docs/09 section 5.3/6.14).
// Never log raw TikFinity payloads or raw chat text at normal levels.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function createLogger({ level = 'info', component = 'bridge', sink = console.log } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  function write(lvl, message, context) {
    if (LEVELS[lvl] < threshold) return;
    const record = { timestamp: new Date().toISOString(), level: lvl, component, message };
    if (context && typeof context === 'object') Object.assign(record, context);
    try {
      sink(JSON.stringify(record));
    } catch {
      sink(JSON.stringify({ timestamp: record.timestamp, level: lvl, component, message, context_error: 'unserializable' }));
    }
  }
  return {
    debug: (m, c) => write('debug', m, c),
    info: (m, c) => write('info', m, c),
    warn: (m, c) => write('warn', m, c),
    error: (m, c) => write('error', m, c),
    child: (childComponent) => createLogger({ level, component: childComponent, sink }),
  };
}

module.exports = { createLogger };

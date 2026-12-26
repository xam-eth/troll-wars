'use strict';
// Balancing regression test: seeded simulation against the real MatchEngine
// (tools/balance-sim.js). Small match counts keep npm test fast; the full
// 2000-match numbers live in BALANCING-REPORT.md. Assertions encode Sean's
// locked principles, not exact values:
//   gift = comedy intervention, NOT victory; non-gifters can win;
//   activity+skill > money; no team bias.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { runScenario } = require('../tools/balance-sim');
const { loadConfig } = require('../bridge/src/config');

const MATCHES = 200;
const config = loadConfig({});

function headToHead(matches, tagA, tagB) {
  let aWins = 0; let n = 0;
  for (const m of matches) {
    const a = m.records.find((r) => r.tag === tagA);
    const b = m.records.find((r) => r.tag === tagB);
    if (!a || !b) continue;
    n += 1;
    if (a.total > b.total) aWins += 1;
  }
  return aWins / n;
}

test('sim: equal-skill gifter does not materially out-win non-gifter twin', () => {
  for (const variant of ['gifter2', 'whale4', 'whale1']) {
    const res = runScenario('paired-gift',
      { matches: MATCHES, seed: 43, config, variant });
    const rate = headToHead(res, 'gifter', 'twin');
    assert.ok(rate < 0.58,
      `${variant} gifter beats twin ${(rate * 100).toFixed(1)}% (pay-to-win?)`);
    assert.ok(rate > 0.32,
      `${variant} gifter beats twin ${(rate * 100).toFixed(1)}% (gift punished?)`);
  }
});

test('sim: lazy whale loses to active free player', () => {
  const res = runScenario('whale', { matches: MATCHES, seed: 44, config });
  const rate = headToHead(res, 'whale', 'activeFree');
  assert.ok(rate < 0.35, `whale beats active-free ${(rate * 100).toFixed(1)}%`);
});

test('sim: alt-account vote farm loses to legit popular surge', () => {
  const res = runScenario('vote-farm', { matches: MATCHES, seed: 45, config });
  const rate = headToHead(res, 'farmer', 'legitPopular');
  assert.ok(rate < 0.35, `farmer beats legit ${(rate * 100).toFixed(1)}%`);
});

test('sim: no team bias in mixed lobby', () => {
  const res = runScenario('mixed', { matches: MATCHES, seed: 42, config });
  const redRate = res.filter((m) => m.winningTeam === 'RED').length / res.length;
  assert.ok(redRate > 0.35 && redRate < 0.65, `RED win rate ${redRate}`);
  // Leader after MATCH is advantaged but not locked in.
  const held = res.filter((m) => m.leaderAfterMatch === m.winnerId).length / res.length;
  assert.ok(held > 0.35 && held < 0.85, `leader held ${held}`);
});

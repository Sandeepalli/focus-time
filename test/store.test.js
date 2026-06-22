'use strict';

// Plain node assert tests for the data layer. No Electron required:
//   npm test   (or)   node test/store.test.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../store');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('store.js');

test('dayKey formats a known local date as YYYY-MM-DD', () => {
  const d = new Date(2026, 5, 22); // June 22, 2026 local
  assert.strictEqual(store.dayKey(d), '2026-06-22');
});

test('daysBetween counts whole days', () => {
  assert.strictEqual(store.daysBetween('2026-06-20', '2026-06-22'), 2);
  assert.strictEqual(store.daysBetween('2026-06-22', '2026-06-22'), 0);
});

test('addSession increments all-time and the day bucket', () => {
  const data = store.defaultData();
  store.addSession(data, 600, '2026-06-22');
  store.addSession(data, 300, '2026-06-22');
  assert.strictEqual(data.allTimeSeconds, 900);
  assert.strictEqual(data.days['2026-06-22'], 900);
});

test('addSession ignores zero/negative/invalid seconds', () => {
  const data = store.defaultData();
  store.addSession(data, 0, '2026-06-22');
  store.addSession(data, -50, '2026-06-22');
  store.addSession(data, NaN, '2026-06-22');
  assert.strictEqual(data.allTimeSeconds, 0);
  assert.deepStrictEqual(data.days, {});
});

test('pruneOldDays drops >=60-day-old entries but keeps all-time total', () => {
  const data = store.defaultData();
  data.allTimeSeconds = 100000;
  data.days = {
    '2026-06-22': 3600, // today
    '2026-05-23': 1800, // 30 days ago -> kept
    '2026-04-23': 1200, // 60 days ago -> pruned
    '2026-01-01': 600, // way old -> pruned
  };
  store.pruneOldDays(data, '2026-06-22');
  assert.ok(data.days['2026-06-22'], 'today kept');
  assert.ok(data.days['2026-05-23'], '30 days kept');
  assert.ok(!data.days['2026-04-23'], '60 days pruned');
  assert.ok(!data.days['2026-01-01'], 'old pruned');
  assert.strictEqual(data.allTimeSeconds, 100000, 'all-time untouched by prune');
});

test('loadData returns defaults for a missing file', () => {
  const data = store.loadData(path.join(os.tmpdir(), 'focus-does-not-exist-xyz.json'));
  assert.strictEqual(data.allTimeSeconds, 0);
  assert.strictEqual(data.lastDurationMin, store.DEFAULT_DURATION_MIN);
  assert.deepStrictEqual(data.days, {});
});

test('loadData falls back to defaults on corrupt JSON', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'focus-')), 'corrupt.json');
  fs.writeFileSync(file, '{ this is not json', 'utf8');
  const data = store.loadData(file);
  assert.strictEqual(data.allTimeSeconds, 0);
  assert.deepStrictEqual(data.days, {});
});

test('saveData then loadData round-trips the data', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'focus-')), 'data.json');
  const data = store.defaultData();
  store.addSession(data, 1500, '2026-06-22');
  data.lastDurationMin = 50;
  store.saveData(file, data);

  const reloaded = store.loadData(file);
  assert.strictEqual(reloaded.allTimeSeconds, 1500);
  assert.strictEqual(reloaded.days['2026-06-22'], 1500);
  assert.strictEqual(reloaded.lastDurationMin, 50);
});

test('getStats returns today, all-time, and last duration', () => {
  const data = store.defaultData();
  store.addSession(data, 1200, '2026-06-22');
  data.lastDurationMin = 30;
  const stats = store.getStats(data, '2026-06-22');
  assert.strictEqual(stats.todaySeconds, 1200);
  assert.strictEqual(stats.allTimeSeconds, 1200);
  assert.strictEqual(stats.lastDurationMin, 30);
});

console.log(`\n${passed} tests passed`);

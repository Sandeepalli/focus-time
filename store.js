'use strict';

// Pure data layer for Focus-Time. Takes a file path so it can be unit-tested
// without Electron. The renderer never calls this directly — the main process
// does, behind an IPC bridge.

const fs = require('fs');
const path = require('path');

const RETENTION_DAYS = 60;
const DEFAULT_DURATION_MIN = 25;

function defaultData() {
  return {
    version: 1,
    allTimeSeconds: 0,
    lastDurationMin: DEFAULT_DURATION_MIN,
    days: {},
  };
}

// Local-time YYYY-MM-DD key for a given Date (defaults to now).
function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Parse a YYYY-MM-DD key back into a local Date at midnight.
function parseDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Whole days between two YYYY-MM-DD keys (today - older).
function daysBetween(olderKey, todayKey) {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const older = parseDayKey(olderKey).getTime();
  const today = parseDayKey(todayKey).getTime();
  return Math.round((today - older) / MS_PER_DAY);
}

// Load data from disk, falling back to defaults on missing/corrupt files.
// Merges onto defaults so partial/older files still get every field.
function loadData(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaultData();
    return {
      ...defaultData(),
      ...parsed,
      days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
      allTimeSeconds: Number.isFinite(parsed.allTimeSeconds) ? parsed.allTimeSeconds : 0,
    };
  } catch (err) {
    return defaultData();
  }
}

// Atomic-ish write: write to a temp file then rename over the target.
function saveData(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

// Add a focus session (in seconds) to the all-time total and today's bucket.
// Mutates and returns `data`. Negative/invalid seconds are ignored.
function addSession(data, seconds, todayKey = dayKey()) {
  const secs = Math.max(0, Math.round(seconds || 0));
  if (secs === 0) return data;
  data.allTimeSeconds = (data.allTimeSeconds || 0) + secs;
  data.days[todayKey] = (data.days[todayKey] || 0) + secs;
  return data;
}

// Drop per-day entries older than RETENTION_DAYS. The all-time total is never
// touched here — that is what makes the lifetime number permanent.
function pruneOldDays(data, todayKey = dayKey()) {
  for (const key of Object.keys(data.days)) {
    if (daysBetween(key, todayKey) >= RETENTION_DAYS) {
      delete data.days[key];
    }
  }
  return data;
}

// Convenience: the stats the UI cares about.
function getStats(data, todayKey = dayKey()) {
  return {
    todaySeconds: data.days[todayKey] || 0,
    allTimeSeconds: data.allTimeSeconds || 0,
    lastDurationMin: data.lastDurationMin || DEFAULT_DURATION_MIN,
  };
}

module.exports = {
  RETENTION_DAYS,
  DEFAULT_DURATION_MIN,
  defaultData,
  dayKey,
  parseDayKey,
  daysBetween,
  loadData,
  saveData,
  addSession,
  pruneOldDays,
  getStats,
};

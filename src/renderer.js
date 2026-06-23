'use strict';

// Timer state machine: idle -> running -> (stopped | completed) -> idle.
// The live countdown is driven off a captured wall-clock start time rather than
// counting ticks, so it stays accurate even if intervals drift or the machine
// sleeps mid-session.

const durationInput = document.getElementById('duration-input');
const countdownEl = document.getElementById('countdown');
const statusEl = document.getElementById('status');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const todayTotalEl = document.getElementById('today-total');
const allTimeTotalEl = document.getElementById('alltime-total');

let state = 'idle';
let startTimestamp = 0;
let targetSeconds = 0;
let tickHandle = null;

// --- formatting helpers ---

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatTotal(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${m}m`;
}

function renderStats(stats) {
  todayTotalEl.textContent = formatTotal(stats.todaySeconds);
  allTimeTotalEl.textContent = formatTotal(stats.allTimeSeconds);
}

// --- session-complete alerts ---

// Play a short two-tone chime generated with the Web Audio API, so no audio
// asset is needed and nothing has to be bundled or fetched.
function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [
      { freq: 660, start: 0, dur: 0.18 },
      { freq: 880, start: 0.2, dur: 0.28 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = note.freq;
      const t0 = now + note.start;
      const t1 = t0 + note.dur;
      // Quick attack, smooth decay so it sounds like a soft bell, not a click.
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1);
    }
    // Release the context shortly after the last note finishes.
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch (err) {
    /* audio unavailable — fail silently */
  }
}

// Show a desktop notification popup. Requests permission on first use.
function notifyDone(minutes) {
  try {
    if (typeof Notification === 'undefined') return;
    const show = () =>
      new Notification('Focus Time', {
        body: `Your ${minutes}-minute focus session is complete.`,
      });
    if (Notification.permission === 'granted') {
      show();
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') show();
      });
    }
  } catch (err) {
    /* notifications unavailable — fail silently */
  }
}

// --- timer lifecycle ---

function elapsedSeconds() {
  return (Date.now() - startTimestamp) / 1000;
}

function setRunningUI(running) {
  startBtn.disabled = running;
  stopBtn.disabled = !running;
  durationInput.disabled = running;
}

function tick() {
  const remaining = targetSeconds - elapsedSeconds();
  if (remaining <= 0) {
    complete();
    return;
  }
  countdownEl.textContent = formatClock(remaining);
}

async function start() {
  if (state === 'running') return;
  const minutes = Math.max(1, Math.min(180, Math.round(Number(durationInput.value) || 25)));
  durationInput.value = minutes;
  targetSeconds = minutes * 60;
  startTimestamp = Date.now();
  state = 'running';

  countdownEl.classList.remove('complete');
  statusEl.classList.remove('complete');
  statusEl.textContent = 'Focusing…';
  countdownEl.textContent = formatClock(targetSeconds);
  setRunningUI(true);

  await window.focusAPI.setDuration(minutes);
  tickHandle = setInterval(tick, 250);
}

// Finish the session and log `seconds`. `completed` toggles the visual state.
async function finish(seconds, completed) {
  clearInterval(tickHandle);
  tickHandle = null;
  state = 'idle';
  setRunningUI(false);

  const stats = await window.focusAPI.logSession(seconds);
  renderStats(stats);

  if (completed) {
    countdownEl.classList.add('complete');
    statusEl.classList.add('complete');
    statusEl.textContent = 'Session complete';
    countdownEl.textContent = '00:00';
  } else {
    statusEl.textContent = `Stopped — logged ${formatClock(seconds)}`;
    countdownEl.textContent = formatClock(targetSeconds);
  }
}

function complete() {
  playChime();
  notifyDone(Math.round(targetSeconds / 60));
  finish(targetSeconds, true);
}

function stop() {
  if (state !== 'running') return;
  const elapsed = Math.min(targetSeconds, Math.round(elapsedSeconds()));
  finish(elapsed, false);
}

// --- wiring ---

startBtn.addEventListener('click', start);
stopBtn.addEventListener('click', stop);

durationInput.addEventListener('change', () => {
  if (state !== 'running') {
    const minutes = Math.max(1, Math.min(180, Math.round(Number(durationInput.value) || 25)));
    durationInput.value = minutes;
    countdownEl.textContent = formatClock(minutes * 60);
  }
});

// Initial load: pull stats and the remembered duration.
(async function init() {
  const stats = await window.focusAPI.getStats();
  renderStats(stats);
  durationInput.value = stats.lastDurationMin;
  countdownEl.textContent = formatClock(stats.lastDurationMin * 60);
})();

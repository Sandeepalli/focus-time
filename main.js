'use strict';

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const store = require('./store');

let dataFilePath;

function getDataFilePath() {
  if (!dataFilePath) {
    dataFilePath = path.join(app.getPath('userData'), 'focus-data.json');
  }
  return dataFilePath;
}

// Load, prune the 60-day window, and persist. Returns the data object.
function loadAndPrune() {
  const filePath = getDataFilePath();
  const data = store.loadData(filePath);
  store.pruneOldDays(data);
  store.saveData(filePath, data);
  return data;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 420,
    height: 560,
    resizable: false,
    title: 'Focus Time',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.removeMenu();
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

// IPC: current stats (prunes on read so the 60-day window stays fresh).
ipcMain.handle('focus:getStats', () => {
  const data = loadAndPrune();
  return store.getStats(data);
});

// IPC: log a finished session (seconds), then return fresh stats.
ipcMain.handle('focus:logSession', (_event, seconds) => {
  const filePath = getDataFilePath();
  const data = store.loadData(filePath);
  store.addSession(data, seconds);
  store.pruneOldDays(data);
  store.saveData(filePath, data);
  return store.getStats(data);
});

// IPC: remember the last-used duration (minutes).
ipcMain.handle('focus:setDuration', (_event, minutes) => {
  const filePath = getDataFilePath();
  const data = store.loadData(filePath);
  const min = Math.max(1, Math.round(minutes || store.DEFAULT_DURATION_MIN));
  data.lastDurationMin = min;
  store.saveData(filePath, data);
  return min;
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

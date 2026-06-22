'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Safe, minimal API surface exposed to the renderer. No Node/fs access leaks
// through — the renderer can only call these three operations.
contextBridge.exposeInMainWorld('focusAPI', {
  getStats: () => ipcRenderer.invoke('focus:getStats'),
  logSession: (seconds) => ipcRenderer.invoke('focus:logSession', seconds),
  setDuration: (minutes) => ipcRenderer.invoke('focus:setDuration', minutes),
});

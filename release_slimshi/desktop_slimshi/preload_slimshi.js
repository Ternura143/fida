/* Loaded only when Steam is active (see steam_slimshi.js). Gives the page one narrow call, nothing else. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('steamBridge', {
  achievement: (id) => ipcRenderer.send('steam-achievement', String(id))
});

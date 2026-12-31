const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('host', {
  at: { book: 'lib://app/book/', audio: 'lib://app/audio/' },
  ask: async (name, ...a) => { const r = await ipcRenderer.invoke('ask', name, ...a); if (r.error) throw new Error(r.error); return r.ok; },
  on: f => ipcRenderer.on('event', (_, name, data) => f(name, data))
});

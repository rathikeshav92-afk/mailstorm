const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mailstorm', {
  call: async (name, arg) => {
    const r = await ipcRenderer.invoke('call', name, arg);
    if (r.error) throw new Error(r.error);
    return r.value;
  },
  on: fn => ipcRenderer.on('event', (_, e) => fn(e)),
});

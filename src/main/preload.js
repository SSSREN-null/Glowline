const { contextBridge, ipcRenderer } = require('electron');
const on = (channel) => (fn) => ipcRenderer.on(channel, (_e, value) => fn(value));
contextBridge.exposeInMainWorld('glow', {
  menuArt: (key) => ipcRenderer.invoke('menu-art', key),
  state: () => ipcRenderer.invoke('state'),
  onState: on('state'),
  onLevel: on('level'),
  change: (patch) => ipcRenderer.send('change', patch),
  reset: () => ipcRenderer.send('reset'),
  toggleHidden: () => ipcRenderer.send('toggle-hidden'),
  hideMenu: () => ipcRenderer.send('hide-menu'),
  media: (code) => ipcRenderer.send('media', code),
  profile: () => ipcRenderer.send('profile'),
  minimize: () => ipcRenderer.send('minimize'),
  maximize: () => ipcRenderer.send('maximize'),
  onMaximized: on('maximized'),
  retryLyrics: key => ipcRenderer.send('retry-lyrics', key),
  lrc: (text, trackKey) => ipcRenderer.invoke('lrc', text, trackKey),
});

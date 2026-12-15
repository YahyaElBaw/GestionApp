const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronWindow', {
  isElectron: true,
  setTitleBarTheme: (isDark) => {
    ipcRenderer.send('titlebar:theme', Boolean(isDark));
  },
});

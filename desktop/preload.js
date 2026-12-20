// Lo poco que la app de la web puede pedirle a la computadora: qué pantallas hay conectadas.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lamiesDesktop', {
  platform: process.platform,
  screens: () => ipcRenderer.invoke('lamies:screens'),
});

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('quietCinema', {
    getBootstrap: () => ipcRenderer.invoke('app:bootstrap'),
    scanTvs: () => ipcRenderer.invoke('tv:scan'),
    inspectTv: (ip) => ipcRenderer.invoke('tv:inspect', ip),
    addManualTv: (ip, alias) => ipcRenderer.invoke('tv:add', { ip, alias }),
    signInSamsung: (duids) => ipcRenderer.invoke('cert:samsung-signin', { duids }),
    importP12: (payload) => ipcRenderer.invoke('cert:import-p12', payload),
    installTv: (ip) => ipcRenderer.invoke('tv:install', ip),
    launchTv: (ip) => ipcRenderer.invoke('tv:launch', ip),
    openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
    quitApp: () => ipcRenderer.invoke('app:quit'),
    onProgress: (cb) => {
        const listener = (_event, payload) => cb(payload);
        ipcRenderer.on('install:progress', listener);
        return () => ipcRenderer.removeListener('install:progress', listener);
    }
});

import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  selectStorage: (): Promise<void> => ipcRenderer.invoke('select-storage'),
  getStoragePath: (): Promise<string> => ipcRenderer.invoke('get-storage-path'),
});

// Lets CSS target Electron-specific layout adjustments
document.documentElement.classList.add('is-electron');

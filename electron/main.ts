import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import http from 'http';

const configPath = path.join(app.getPath('userData'), 'notevault-config.json');

function readConfig(): { storagePath?: string } {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8')) as { storagePath?: string };
  } catch {
    return {};
  }
}

function writeConfig(data: { storagePath?: string }): void {
  fs.writeFileSync(configPath, JSON.stringify(data, null, 2));
}

const config = readConfig();

// Must be set before requiring the server so fileService picks them up
process.env.STORAGE_PATH = config.storagePath ?? path.join(app.getPath('userData'), 'storage');
process.env.AUTH_ENABLED = 'false';
process.env.NODE_ENV = 'production';
process.env.PORT = '3001';

// Start Express server inline — Electron's main process is Node.js
// eslint-disable-next-line @typescript-eslint/no-require-imports
require(path.join(__dirname, '..', 'server', 'dist', 'index.js'));

ipcMain.handle('select-storage', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Choose notebooks folder',
    defaultPath: process.env.STORAGE_PATH,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (!result.canceled && result.filePaths[0]) {
    writeConfig({ ...readConfig(), storagePath: result.filePaths[0] });
    app.relaunch();
    app.exit(0);
  }
});

ipcMain.handle('get-storage-path', () => process.env.STORAGE_PATH);

function waitForServer(cb: () => void, attempts = 0): void {
  const req = http.get('http://localhost:3001/api/health', () => {
    req.destroy();
    cb();
  });
  req.on('error', () => {
    if (attempts < 50) {
      setTimeout(() => waitForServer(cb, attempts + 1), 100);
    }
  });
  req.end();
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.webContents.on('dom-ready', () => {
    void win.webContents.insertCSS(`
      .topbar                                              { -webkit-app-region: drag; }
      .topbar-left                                         { padding-left: 80px; }
      .topbar button, .topbar input, .topbar select,
      .search-wrap, .topbar-right                          { -webkit-app-region: no-drag; }
    `);
  });

  waitForServer(() => {
    void win.loadURL('http://localhost:3001');
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

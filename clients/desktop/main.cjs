'use strict';

const { app, BrowserWindow, Menu, shell, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { STUDIO_URL, isStudioURL, isDocumentAllowed, isRequestAllowed } = require('./policy.cjs');

const offlinePath = path.join(__dirname, '..', 'www', 'offline.html');
const offlineURL = pathToFileURL(offlinePath).href;
const smokeTest = process.argv.includes('--studio-smoke-test');
let mainWindow;
let offlineLoad;

app.setName('Riseup Labs Studio');
app.enableSandbox();

function configureSession(studioSession) {
  studioSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  studioSession.setPermissionCheckHandler(() => false);
  studioSession.on('will-download', (event) => event.preventDefault());
  studioSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isRequestAllowed(details, offlineURL) });
  });
}

function loadStudio() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadURL(STUDIO_URL).catch(() => showOffline());
  }
}

function showOffline() {
  if (!mainWindow || mainWindow.isDestroyed()) return Promise.resolve();
  if (offlineLoad) return offlineLoad;
  if (mainWindow.webContents.getURL() === offlineURL) return Promise.resolve();
  offlineLoad = mainWindow.loadFile(offlinePath)
    .catch(error => console.error('Offline view failed:', error.message))
    .finally(() => { offlineLoad = null; });
  return offlineLoad;
}

function createWindow() {
  const studioSession = session.fromPartition('persist:riseuplabs-studio');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 360,
    minHeight: 600,
    title: 'Riseup Labs Studio',
    backgroundColor: '#171717',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    show: !smokeTest,
    webPreferences: {
      session: studioSession,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      navigateOnDragDrop: false,
      devTools: !app.isPackaged && !smokeTest,
      safeDialogs: true,
      disableDialogs: true
    }
  });
  const contents = mainWindow.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (isStudioURL(url)) setImmediate(() => {
      if (!contents.isDestroyed()) contents.loadURL(url).catch(showOffline);
    });
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isDocumentAllowed(url, offlineURL)) event.preventDefault();
  });
  contents.on('will-redirect', (event, url) => {
    if (!isDocumentAllowed(url, offlineURL)) event.preventDefault();
  });
  contents.on('will-frame-navigate', (event) => {
    if (!isDocumentAllowed(event.url, offlineURL)) event.preventDefault();
  });
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.on('did-fail-load', (_event, errorCode, _description, _url, isMainFrame) => {
    if (isMainFrame && errorCode !== -3) showOffline();
  });
  contents.on('render-process-gone', showOffline);
  mainWindow.on('closed', () => { mainWindow = null; });
  if (smokeTest) return mainWindow.loadFile(offlinePath);
  loadStudio();
}

function installMenu() {
  const menu = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: 'Studio', submenu: [
      { label: 'Reconnect to Studio', accelerator: 'CmdOrCtrl+R', click: loadStudio },
      { label: 'Open Studio in Browser', click: () => shell.openExternal(STUDIO_URL) },
      { type: 'separator' },
      { role: process.platform === 'darwin' ? 'close' : 'quit' }
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(async () => {
    configureSession(session.fromPartition('persist:riseuplabs-studio'));
    installMenu();
    await createWindow();
    if (smokeTest) {
      const assert = require('node:assert/strict');
      const prefs = mainWindow.webContents.getLastWebPreferences();
      assert.equal(prefs.sandbox, true);
      assert.equal(prefs.contextIsolation, true);
      assert.equal(prefs.nodeIntegration, false);
      assert.equal(prefs.webviewTag, false);
      assert.equal(mainWindow.webContents.getURL(), offlineURL);
      const renderer = await mainWindow.webContents.executeJavaScript('({ node: typeof process, title: document.title, retry: document.querySelector("a").href })');
      assert.equal(renderer.node, 'undefined');
      assert.equal(renderer.title, 'Riseup Labs Studio — Connection');
      assert.equal(renderer.retry, STUDIO_URL + '/');
      const fs = require('node:fs');
      const evidenceDir = path.join(process.cwd(), 'build');
      fs.mkdirSync(evidenceDir, { recursive: true });
      fs.writeFileSync(path.join(evidenceDir, 'desktop-smoke.png'), (await mainWindow.webContents.capturePage()).toPNG());
      await assert.rejects(mainWindow.webContents.loadURL('https://studio.rultest5.com.evil.invalid'));
      await showOffline();
      console.log('STUDIO_SMOKE_PASS: sandbox, isolated renderer, offline view, retry and blocked foreign origin');
      app.exit(0);
    }
  }).catch(error => {
    console.error(error);
    app.exit(1);
  });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}

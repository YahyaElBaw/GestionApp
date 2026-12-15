const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const BACKEND_ORIGIN = process.env.GESTION_BACKEND_URL || 'https://gestion-app-ten-rust.vercel.app';
const WEB_DIR = path.join(__dirname, 'web');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

function rewriteSetCookieForLocalhost(cookies) {
  if (!Array.isArray(cookies)) return cookies;
  return cookies.map((cookie) =>
    cookie
      .replace(/;\s*Domain=[^;]+/gi, '')
      .replace(/;\s*Secure/gi, '')
      .replace(/;\s*SameSite=None/gi, '; SameSite=Lax'),
  );
}

function proxyApiRequest(req, res) {
  const targetUrl = new URL(req.url, BACKEND_ORIGIN);
  const client = targetUrl.protocol === 'https:' ? https : http;

  const headers = { ...req.headers };
  headers.host = targetUrl.host;
  headers.origin = BACKEND_ORIGIN;
  delete headers['accept-encoding'];

  const proxyReq = client.request(
    targetUrl,
    {
      method: req.method,
      headers,
    },
    (proxyRes) => {
      const resHeaders = { ...proxyRes.headers };
      if (resHeaders['set-cookie']) {
        resHeaders['set-cookie'] = rewriteSetCookieForLocalhost(resHeaders['set-cookie']);
      }
      res.writeHead(proxyRes.statusCode || 502, resHeaders);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    }
    res.end(
      JSON.stringify({
        statusCode: 502,
        message: `Impossible de contacter le serveur (${err.message})`,
      }),
    );
  });

  req.pipe(proxyReq);
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(WEB_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(WEB_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.url && req.url.startsWith('/api')) {
        proxyApiRequest(req, res);
        return;
      }
      serveStatic(req, res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

let mainWindow = null;
let localServer = null;

async function createWindow() {
  const { server, port } = await startLocalServer();
  localServer = server;

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Gestion — Trésorerie',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#4B5569',
      height: 64,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1') || url.startsWith('blob:')) {
      return { action: 'allow' };
    }
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

let lastUpdaterState = {
  status: 'idle',
  version: null,
  percent: 0,
  message: null,
};

function emitUpdaterStatus(next) {
  lastUpdaterState = { ...lastUpdaterState, ...next };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', lastUpdaterState);
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    emitUpdaterStatus({ status: 'checking', percent: 0, message: null });
  });

  autoUpdater.on('update-available', (info) => {
    emitUpdaterStatus({
      status: 'available',
      version: info?.version || null,
      percent: 0,
      message: null,
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    emitUpdaterStatus({
      status: 'not-available',
      version: info?.version || app.getVersion(),
      percent: 0,
      message: null,
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    emitUpdaterStatus({
      status: 'downloading',
      percent: Math.round(progress?.percent || 0),
      message: null,
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('[autoUpdater] Error:', err?.message || err);
    emitUpdaterStatus({
      status: 'error',
      message: err?.message || 'Erreur lors de la vérification des mises à jour.',
    });
  });

  autoUpdater.on('update-downloaded', async (info) => {
    emitUpdaterStatus({
      status: 'downloaded',
      version: info?.version || null,
      percent: 100,
      message: null,
    });

    const result = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Mise à jour disponible',
      message: `La version ${info.version} de Gestion a été téléchargée.`,
      detail: "Voulez-vous redémarrer l'application maintenant pour installer la mise à jour ?",
      buttons: ['Redémarrer maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    });

    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  });

  void autoUpdater.checkForUpdatesAndNotify().catch((err) => {
    console.error('[autoUpdater] Check failed:', err?.message || err);
  });

  setInterval(() => {
    void autoUpdater.checkForUpdatesAndNotify().catch((err) => {
      console.error('[autoUpdater] Periodic check failed:', err?.message || err);
    });
  }, 15 * 60 * 1000);
}

ipcMain.handle('updater:get-version', () => app.getVersion());

ipcMain.handle('updater:get-status', () => lastUpdaterState);

ipcMain.handle('updater:check', async () => {
  if (!app.isPackaged) {
    const devState = {
      status: 'dev',
      version: app.getVersion(),
      percent: 0,
      message: 'La mise à jour automatique fonctionne uniquement dans la version installée (.exe).',
    };
    emitUpdaterStatus(devState);
    return devState;
  }

  emitUpdaterStatus({ status: 'checking', percent: 0, message: null });
  try {
    await autoUpdater.checkForUpdates();
    return lastUpdaterState;
  } catch (err) {
    const errState = {
      status: 'error',
      message: err?.message || 'Impossible de vérifier les mises à jour.',
    };
    emitUpdaterStatus(errState);
    return errState;
  }
});

ipcMain.on('updater:install', () => {
  if (app.isPackaged) {
    autoUpdater.quitAndInstall();
  }
});

ipcMain.on('titlebar:theme', (_event, isDark) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (typeof mainWindow.setTitleBarOverlay === 'function') {
    mainWindow.setTitleBarOverlay({
      color: '#00000000',
      symbolColor: isDark ? '#B2BCD2' : '#4B5569',
      height: 64,
    });
  }
});

app.whenReady().then(async () => {
  await createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

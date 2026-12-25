'use strict';

const http = require('http');
const path = require('path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { TvEngine, getLocalLanInterfaces, resolveSdbBinary, resolveUnsignedWgt } = require('./lib/tv-engine');
const {
    SAMSUNG_OAUTH_CONFIG,
    loadCertMeta,
    buildSamsungOAuthUrl,
    extractAuthFromParams,
    parseOAuthCallbackUrl,
    provisionSamsungCertificates,
    importP12Certificates
} = require('./lib/samsung-cert');

let mainWindow = null;
let engine = null;

function createMainWindow() {
    const iconPath = path.join(__dirname, 'build', 'icon.png');
    mainWindow = new BrowserWindow({
        width: 720,
        height: 610,
        minWidth: 640,
        minHeight: 540,
        icon: iconPath,
        backgroundColor: '#F5F5F7',
        titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    if (process.platform === 'darwin' && app.dock) {
        try { app.dock.setIcon(iconPath); } catch { /* ignore */ }
    }

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function openSamsungSignInModal(parentWindow) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let authWin = null;
        let callbackServer = null;

        const finish = (err, data) => {
            if (settled) return;
            settled = true;
            if (callbackServer) {
                try { callbackServer.close(); } catch { /* ignore */ }
                callbackServer = null;
            }
            if (authWin && !authWin.isDestroyed()) {
                try { authWin.close(); } catch { /* ignore */ }
            }
            if (err) reject(err);
            else resolve(data);
        };

        // Local loopback server matching Samsung Certificate Extension's redirect_uri
        callbackServer = http.createServer((req, res) => {
            const reqUrl = new URL(req.url || '/', `http://localhost:${SAMSUNG_OAUTH_CONFIG.callbackPort}`);
            if (reqUrl.pathname !== SAMSUNG_OAUTH_CONFIG.callbackPath) {
                res.writeHead(404);
                res.end('Not found');
                return;
            }

            const respondOk = () => {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<html><body style="font-family:-apple-system,sans-serif;text-align:center;padding:48px;background:#0a0c0f;color:#f4f6f9;"><h2>Signed in!</h2><p>Returning to Quiet Cinema Installer…</p></body></html>');
            };

            const fromQuery = extractAuthFromParams(reqUrl.searchParams);
            if (fromQuery) {
                respondOk();
                finish(null, fromQuery);
                return;
            }

            if (req.method === 'POST') {
                let raw = '';
                req.on('data', (chunk) => { raw += chunk.toString('utf8'); });
                req.on('end', () => {
                    const formParams = new URLSearchParams(raw);
                    const fromBody = extractAuthFromParams(formParams);
                    if (fromBody) {
                        respondOk();
                        finish(null, fromBody);
                    } else {
                        res.writeHead(400, { 'Content-Type': 'text/plain' });
                        res.end('Missing Samsung access token in callback.');
                    }
                });
                return;
            }

            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<html><body>Waiting for Samsung sign-in…</body></html>');
        });

        callbackServer.on('error', (err) => {
            finish(new Error(`Could not start local sign-in callback on port ${SAMSUNG_OAUTH_CONFIG.callbackPort}: ${err.message}`));
        });

        callbackServer.listen(SAMSUNG_OAUTH_CONFIG.callbackPort, '127.0.0.1', () => {
            authWin = new BrowserWindow({
                width: 520,
                height: 700,
                parent: parentWindow || undefined,
                modal: Boolean(parentWindow),
                title: 'Sign in with Samsung Account',
                backgroundColor: '#FFFFFF',
                webPreferences: {
                    nodeIntegration: false,
                    contextIsolation: true
                }
            });

            const handleUrl = (url) => {
                if (settled) return;
                const parsed = parseOAuthCallbackUrl(url);
                if (parsed && parsed.accessToken) {
                    finish(null, parsed);
                }
            };

            authWin.webContents.on('will-redirect', (_e, url) => handleUrl(url));
            authWin.webContents.on('did-navigate', (_e, url) => handleUrl(url));
            authWin.on('closed', () => {
                finish(new Error('Samsung Account sign-in was cancelled.'));
            });

            authWin.loadURL(buildSamsungOAuthUrl());
        });
    });
}

app.whenReady().then(() => {
    const userDataDir = app.getPath('userData');
    engine = new TvEngine({ appRootDir: __dirname, userDataDir });

    createMainWindow();

    ipcMain.handle('app:bootstrap', async () => {
        const ifaces = getLocalLanInterfaces();
        const pkg = resolveUnsignedWgt(__dirname);
        const sdbBin = resolveSdbBinary(__dirname);
        const certMeta = loadCertMeta(userDataDir);
        return {
            appVersion: (pkg && pkg.version) || app.getVersion(),
            hasWgt: Boolean(pkg),
            hasSdb: Boolean(sdbBin),
            hostIps: ifaces.map((x) => x.ip),
            primaryHostIp: ifaces[0] ? ifaces[0].ip : '',
            cert: certMeta,
            devices: engine.getMergedDevices()
        };
    });

    ipcMain.handle('tv:scan', async () => {
        try {
            const devices = await engine.scanTvs();
            return { ok: true, devices };
        } catch (err) {
            return { ok: false, error: err.message, devices: engine.getMergedDevices() };
        }
    });

    ipcMain.handle('tv:inspect', async (_e, ip) => {
        try {
            const info = await engine.inspectTvSdb(ip);
            return { ok: true, info, devices: engine.getMergedDevices() };
        } catch (err) {
            return { ok: false, error: err.message, devices: engine.getMergedDevices() };
        }
    });

    ipcMain.handle('tv:add', async (_e, { ip, alias }) => {
        try {
            const cleanIp = String(ip || '').trim();
            if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(cleanIp)) {
                return { ok: false, error: 'Please enter a valid IPv4 address (e.g. 10.0.0.20).', devices: engine.getMergedDevices() };
            }
            engine.upsertTv({ ip: cleanIp, alias: String(alias || '').trim() || cleanIp });
            const devices = await engine.scanTvs();
            return { ok: true, devices };
        } catch (err) {
            return { ok: false, error: err.message, devices: engine.getMergedDevices() };
        }
    });

    ipcMain.handle('cert:samsung-signin', async (_e, { duids }) => {
        try {
            const oauth = await openSamsungSignInModal(mainWindow);
            const meta = await provisionSamsungCertificates(userDataDir, {
                accessToken: oauth.accessToken,
                userId: oauth.userId,
                email: oauth.email,
                duids
            });
            return { ok: true, cert: meta, devices: engine.getMergedDevices() };
        } catch (err) {
            return { ok: false, error: err.message, devices: engine.getMergedDevices() };
        }
    });

    ipcMain.handle('cert:import-p12', async (_e, payload) => {
        try {
            const meta = await importP12Certificates(userDataDir, payload);
            return { ok: true, cert: meta, devices: engine.getMergedDevices() };
        } catch (err) {
            return { ok: false, error: err.message, devices: engine.getMergedDevices() };
        }
    });

    ipcMain.handle('tv:install', async (_e, ip) => {
        try {
            const result = await engine.installToTv(ip, (progress) => {
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('install:progress', progress);
                }
            });
            return { ok: true, result, devices: engine.getMergedDevices() };
        } catch (err) {
            const needsCert = /NEEDS_CERT|certificate|signature|duid/i.test(err.message || '');
            return {
                ok: false,
                needsCert,
                error: String(err.message || 'Installation failed.').replace(/^NEEDS_CERT:\s*/i, ''),
                devices: engine.getMergedDevices()
            };
        }
    });

    ipcMain.handle('tv:launch', async (_e, ip) => {
        try {
            await engine.launchOnTv(ip);
            return { ok: true };
        } catch (err) {
            return { ok: false, error: err.message };
        }
    });

    ipcMain.handle('app:open-external', async (_e, url) => {
        if (/^https?:\/\//i.test(String(url || ''))) {
            await shell.openExternal(url);
        }
    });

    ipcMain.handle('app:quit', () => {
        app.quit();
    });

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

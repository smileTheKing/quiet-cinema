'use strict';

const http = require('http');
const tls = require('tls');
const crypto = require('crypto');
const dgram = require('dgram');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const DEFAULT_SDB = path.join(
    os.homedir(),
    '.tizen-extension-platform/server/sdktools/data/tools/sdb'
);

const CONFIG = {
    port: Number(process.env.PORT) || 3030,
    tvIp: process.env.TV_IP || '10.0.0.3',
    tvMac: process.env.TV_MAC || 'B8:B4:09:F5:18:A4',
    tvSdbPort: Number(process.env.TV_SDB_PORT) || 26101,
    tvWsPort: 8002,
    tvHttpPort: 8001,
    launcherAppId: process.env.LAUNCHER_ID || 'qyewUk8LBl.MyProject',
    sdbPath: process.env.SDB_PATH || DEFAULT_SDB,
    clientName: 'QuietCinemaRemote',
    tokenFile: path.join(__dirname, 'token.json'),
    guardianFile: path.join(__dirname, 'guardian.json'),
    pollIntervalIdleMs: 1400,
    pollIntervalActiveMs: 320,
    exitConfirmDelayMs: 140,
    relaunchCooldownMs: 3500
};

const APPS = [
    { key: 'youtube', name: 'YouTube', appId: '111299001912', actionType: 'DEEP_LINK', accent: '#E25555' },
    { key: 'netflix', name: 'Netflix', appId: '3201907018807', actionType: 'DEEP_LINK', accent: '#D84343' },
    { key: 'prime', name: 'Prime Video', appId: '3201910019365', actionType: 'DEEP_LINK', accent: '#56B5E8' },
    { key: 'appletv', name: 'Apple TV', appId: '3201807016597', actionType: 'DEEP_LINK', accent: '#D6DCE5' },
    { key: 'spotify', name: 'Spotify', appId: '3201606009684', actionType: 'DEEP_LINK', accent: '#4CC77A' },
    { key: 'browser', name: 'Browser', appId: '3202010022079', actionType: 'NATIVE_LAUNCH', accent: '#7D95F2' }
];

// Additional installed apps on this TV tracked for Auto-Return on exit
const WATCHED_APPS = [
    ...APPS,
    { key: 'disney', name: 'Disney+', appId: '3201901017640', actionType: 'DEEP_LINK', accent: '#4E9AF5' },
    { key: 'xbox', name: 'Xbox', appId: '3202203026799', actionType: 'DEEP_LINK', accent: '#58D66D' },
    { key: 'stremio', name: 'Stremio', appId: '3202306031311', actionType: 'DEEP_LINK', accent: '#8A6FE8' },
    { key: 'crunchyroll', name: 'Crunchyroll', appId: '3202302030097', actionType: 'DEEP_LINK', accent: '#F47521' }
];

function loadJsonFile(filePath, fallback) {
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
        return fallback;
    }
}

function saveJsonFile(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    } catch (err) {
        console.error(`[Guardian] Failed to write ${path.basename(filePath)}:`, err.message);
    }
}

function loadToken() {
    const data = loadJsonFile(CONFIG.tokenFile, null);
    return data && typeof data.token === 'string' && data.token ? data.token : null;
}

function saveToken(token) {
    if (!token || typeof token !== 'string') return;
    saveJsonFile(CONFIG.tokenFile, { token, updatedAt: new Date().toISOString() });
}

function execFileAsync(bin, args, timeoutMs = 4500) {
    return new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error((stderr || stdout || err.message || '').trim()));
                return;
            }
            resolve((stdout || '').trim());
        });
    });
}

function clearTokenFile() {
    try {
        if (fs.existsSync(CONFIG.tokenFile)) {
            fs.unlinkSync(CONFIG.tokenFile);
        }
    } catch (err) {
        console.error('[TV] Failed to remove token file:', err.message);
    }
}

/* Minimal RFC 6455 TLS WebSocket Client (accepts Samsung TV's self-signed cert on port 8002) */
class SamsungTvClient {
    constructor() {
        this.socket = null;
        this.buffer = Buffer.alloc(0);
        this.fragmentBuffers = [];
        this.connected = false;
        this.authenticated = false;
        this.connecting = null;
        this.token = loadToken();
        this.lastEvent = 'idle';
        this.lastError = null;
    }

    buildWsPath() {
        const nameB64 = Buffer.from(CONFIG.clientName).toString('base64');
        let wsPath = `/api/v2/channels/samsung.remote.control?name=${encodeURIComponent(nameB64)}`;
        if (this.token) {
            wsPath += `&token=${encodeURIComponent(this.token)}`;
        }
        return wsPath;
    }

    sendFrame(payloadText) {
        if (!this.socket || !this.connected) {
            throw new Error('Not connected to TV');
        }
        const payload = Buffer.from(payloadText, 'utf8');
        const mask = crypto.randomBytes(4);
        let header;

        if (payload.length < 126) {
            header = Buffer.alloc(2);
            header[0] = 0x81;
            header[1] = 0x80 | payload.length;
        } else if (payload.length < 65536) {
            header = Buffer.alloc(4);
            header[0] = 0x81;
            header[1] = 0x80 | 126;
            header.writeUInt16BE(payload.length, 2);
        } else {
            header = Buffer.alloc(10);
            header[0] = 0x81;
            header[1] = 0x80 | 127;
            header.writeBigUInt64BE(BigInt(payload.length), 2);
        }

        const masked = Buffer.alloc(payload.length);
        for (let i = 0; i < payload.length; i += 1) {
            masked[i] = payload[i] ^ mask[i % 4];
        }

        this.socket.write(Buffer.concat([header, mask, masked]));
    }

    sendPong(payload) {
        if (!this.socket || !this.connected) return;
        const mask = crypto.randomBytes(4);
        let header;
        if (payload.length < 126) {
            header = Buffer.alloc(2);
            header[0] = 0x8a;
            header[1] = 0x80 | payload.length;
        } else if (payload.length < 65536) {
            header = Buffer.alloc(4);
            header[0] = 0x8a;
            header[1] = 0x80 | 126;
            header.writeUInt16BE(payload.length, 2);
        } else {
            header = Buffer.alloc(10);
            header[0] = 0x8a;
            header[1] = 0x80 | 127;
            header.writeBigUInt64BE(BigInt(payload.length), 2);
        }
        const masked = Buffer.alloc(payload.length);
        for (let i = 0; i < payload.length; i += 1) {
            masked[i] = payload[i] ^ mask[i % 4];
        }
        this.socket.write(Buffer.concat([header, mask, masked]));
    }

    parseFrames(onMessage) {
        while (this.buffer.length >= 2) {
            const firstByte = this.buffer[0];
            const secondByte = this.buffer[1];
            const fin = (firstByte & 0x80) !== 0;
            const opcode = firstByte & 0x0f;
            const isMasked = (secondByte & 0x80) !== 0;
            let payloadLen = secondByte & 0x7f;
            let offset = 2;

            if (payloadLen === 126) {
                if (this.buffer.length < 4) return;
                payloadLen = this.buffer.readUInt16BE(2);
                offset = 4;
            } else if (payloadLen === 127) {
                if (this.buffer.length < 10) return;
                payloadLen = Number(this.buffer.readBigUInt64BE(2));
                offset = 10;
            }

            const maskLen = isMasked ? 4 : 0;
            const totalLen = offset + maskLen + payloadLen;
            if (this.buffer.length < totalLen) return;

            let payload = this.buffer.subarray(offset + maskLen, totalLen);
            if (isMasked) {
                const mask = this.buffer.subarray(offset, offset + 4);
                payload = Buffer.from(payload);
                for (let i = 0; i < payload.length; i += 1) {
                    payload[i] ^= mask[i % 4];
                }
            }

            this.buffer = this.buffer.subarray(totalLen);

            if (opcode === 0x08) {
                this.disconnect();
                return;
            }
            if (opcode === 0x09) {
                this.sendPong(payload);
                continue;
            }
            if (opcode === 0x0a) {
                continue;
            }
            if (opcode === 0x01 || opcode === 0x00) {
                if (opcode === 0x01) {
                    this.fragmentBuffers = [Buffer.from(payload)];
                } else if (this.fragmentBuffers.length > 0) {
                    this.fragmentBuffers.push(Buffer.from(payload));
                } else {
                    continue;
                }
                if (!fin) {
                    continue;
                }
                const fullPayload = Buffer.concat(this.fragmentBuffers);
                this.fragmentBuffers = [];
                try {
                    const msg = JSON.parse(fullPayload.toString('utf8'));
                    onMessage(msg);
                } catch {
                    // Ignore non-JSON frames
                }
            }
        }
    }

    disconnect() {
        this.connected = false;
        this.authenticated = false;
        this.connecting = null;
        this.fragmentBuffers = [];
        if (this.socket) {
            try {
                this.socket.destroy();
            } catch {
                // Ignore
            }
            this.socket = null;
        }
        this.buffer = Buffer.alloc(0);
    }

    ensureConnected() {
        if (this.connected && this.authenticated && this.socket && !this.socket.destroyed) {
            return Promise.resolve();
        }
        if (this.connecting) {
            return this.connecting;
        }

        this.lastError = null;
        this.lastEvent = 'connecting';

        this.connecting = new Promise((resolve, reject) => {
            const wsKey = crypto.randomBytes(16).toString('base64');
            let handshakeDone = false;
            let settled = false;

            const finishOk = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.authenticated = true;
                this.connected = true;
                this.connecting = null;
                resolve();
            };

            const finishErr = (err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.lastError = err.message;
                this.disconnect();
                reject(err);
            };

            const timer = setTimeout(() => {
                finishErr(new Error('Timed out waiting for Samsung TV (check TV screen for an Allow prompt).'));
            }, 15000);

            const socket = tls.connect(
                {
                    host: CONFIG.tvIp,
                    port: CONFIG.tvWsPort,
                    rejectUnauthorized: false
                },
                () => {
                    const req = [
                        `GET ${this.buildWsPath()} HTTP/1.1`,
                        `Host: ${CONFIG.tvIp}:${CONFIG.tvWsPort}`,
                        'Upgrade: websocket',
                        'Connection: Upgrade',
                        `Sec-WebSocket-Key: ${wsKey}`,
                        'Sec-WebSocket-Version: 13',
                        '',
                        ''
                    ].join('\r\n');
                    socket.write(req);
                }
            );

            this.socket = socket;
            this.buffer = Buffer.alloc(0);

            socket.on('data', (chunk) => {
                this.buffer = Buffer.concat([this.buffer, chunk]);

                if (!handshakeDone) {
                    const headerEnd = this.buffer.indexOf('\r\n\r\n');
                    if (headerEnd === -1) return;

                    const headerText = this.buffer.subarray(0, headerEnd).toString('utf8');
                    const statusLine = headerText.split('\r\n')[0] || '';
                    if (!/^HTTP\/1\.\d\s+101(\s|$)/i.test(statusLine)) {
                        finishErr(new Error('TV rejected WebSocket upgrade: ' + statusLine));
                        return;
                    }

                    handshakeDone = true;
                    this.connected = true;
                    this.buffer = this.buffer.subarray(headerEnd + 4);
                }

                this.parseFrames((msg) => {
                    this.lastEvent = msg.event || 'message';

                    if (msg.event === 'ms.channel.connect') {
                        if (msg.data && msg.data.token) {
                            this.token = String(msg.data.token);
                            saveToken(this.token);
                            console.log('[TV] Authenticated and saved token.');
                        }
                        finishOk();
                    } else if (msg.event === 'ms.channel.unauthorized') {
                        this.token = null;
                        clearTokenFile();
                        finishErr(new Error('TV denied connection. Check TV screen and select Allow.'));
                    } else if (msg.event === 'ms.channel.timeOut') {
                        finishErr(new Error('TV Allow prompt timed out. Try again and press Allow on the TV.'));
                    }
                });
            });

            socket.on('error', (err) => {
                finishErr(new Error(`TV socket error: ${err.message}`));
            });

            socket.on('close', () => {
                const wasOpen = this.connected || handshakeDone;
                this.connected = false;
                this.authenticated = false;
                this.socket = null;
                if (!settled) {
                    finishErr(new Error(wasOpen ? 'TV closed connection.' : 'Could not reach TV on port 8002.'));
                }
            });
        });

        return this.connecting;
    }

    async sendKey(keyName) {
        await this.ensureConnected();
        this.sendFrame(JSON.stringify({
            method: 'ms.remote.control',
            params: {
                Cmd: 'Click',
                DataOfCmd: keyName,
                Option: 'false',
                TypeOfRemote: 'SendRemoteKey'
            }
        }));
    }

    async sendText(text) {
        await this.ensureConnected();
        const encoded = Buffer.from(text, 'utf8').toString('base64');
        this.sendFrame(JSON.stringify({
            method: 'ms.remote.control',
            params: {
                Cmd: encoded,
                DataOfCmd: 'base64',
                TypeOfRemote: 'SendInputString'
            }
        }));
    }

    async launchApp(appId, actionType) {
        await this.ensureConnected();
        this.sendFrame(JSON.stringify({
            method: 'ms.channel.emit',
            params: {
                event: 'ed.apps.launch',
                to: 'host',
                data: {
                    appId,
                    action_type: actionType || 'DEEP_LINK'
                }
            }
        }));
    }
}

/* ---------- Official TV HTTP Status & SDB Launcher Helpers ---------- */

function httpGetJson(urlPath, timeoutMs = 1200) {
    return new Promise((resolve) => {
        const req = http.get(
            { host: CONFIG.tvIp, port: CONFIG.tvHttpPort, path: urlPath, timeout: timeoutMs },
            (res) => {
                let raw = '';
                res.on('data', (d) => { raw += d; });
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 400) {
                        resolve(null);
                        return;
                    }
                    try {
                        resolve(JSON.parse(raw));
                    } catch {
                        resolve(null);
                    }
                });
            }
        );
        req.on('timeout', () => { req.destroy(); resolve(null); });
        req.on('error', () => resolve(null));
    });
}

async function fetchTvInfo() {
    const json = await httpGetJson('/api/v2/', 1500);
    if (!json) {
        return { reachable: false };
    }
    return {
        reachable: true,
        modelName: json.device && json.device.modelName,
        powerState: (json.device && json.device.PowerState) || 'on',
        developerMode: json.device && json.device.developerMode === '1',
        name: json.device && json.device.name
    };
}

async function fetchAppState(appId) {
    const json = await httpGetJson(`/api/v2/applications/${encodeURIComponent(appId)}`, 1100);
    if (!json) {
        return { appId, running: false, visible: false };
    }
    return {
        appId,
        running: Boolean(json.running),
        visible: Boolean(json.visible)
    };
}

let sdbWarmAt = 0;

async function warmSdbConnection() {
    if (!fs.existsSync(CONFIG.sdbPath)) return;
    if (Date.now() - sdbWarmAt < 45000) return;
    sdbWarmAt = Date.now();
    const target = `${CONFIG.tvIp}:${CONFIG.tvSdbPort}`;
    try {
        await execFileAsync(CONFIG.sdbPath, ['connect', target], 2000);
    } catch {
        // Ignore background pre-warm errors
    }
}

async function launchQuietCinemaViaSdb() {
    if (!fs.existsSync(CONFIG.sdbPath)) {
        throw new Error(`sdb not found at ${CONFIG.sdbPath}`);
    }
    const target = `${CONFIG.tvIp}:${CONFIG.tvSdbPort}`;
    const runWasExecute = async () => {
        const out = await execFileAsync(CONFIG.sdbPath, [
            '-s', target, 'shell', '0', 'was_execute', CONFIG.launcherAppId
        ], 1600);
        if (/error|fail|closed|not found/i.test(out) && !/successfully|launched/i.test(out)) {
            throw new Error(out);
        }
        return out;
    };

    try {
        return await runWasExecute();
    } catch {
        // Reconnect sdb once (e.g. after TV woke from standby) with tight timeout and retry
        await execFileAsync(CONFIG.sdbPath, ['connect', target], 1800);
        sdbWarmAt = Date.now();
        return runWasExecute();
    }
}

async function launchQuietCinema(tvClient) {
    const errors = [];
    let wsEmitted = false;

    // Fast path (~15ms): if authenticated TLS WebSocket is already open, emit launch immediately
    // and also fire pre-warmed SDB (~350ms) so developer-mode apps always foreground reliably.
    if (tvClient && tvClient.connected && tvClient.authenticated) {
        wsEmitted = true;
        tvClient.launchApp(CONFIG.launcherAppId, 'NATIVE_LAUNCH').catch(() => {});
    }

    try {
        await launchQuietCinemaViaSdb();
        return { method: 'sdb' };
    } catch (err) {
        errors.push(`sdb: ${err.message}`);
    }

    if (wsEmitted) {
        return { method: 'websocket' };
    }

    try {
        await tvClient.launchApp(CONFIG.launcherAppId, 'NATIVE_LAUNCH');
        return { method: 'websocket' };
    } catch (err) {
        errors.push(`ws: ${err.message}`);
    }

    throw new Error(`Could not launch Quiet Cinema (${errors.join(' | ')})`);
}

/* ---------- Auto-Return Launcher Guardian ---------- */

class LauncherGuardian {
    constructor(tvClient) {
        this.tvClient = tvClient;
        const saved = loadJsonFile(CONFIG.guardianFile, {});
        this.enabled = saved.enabled !== false; // Enabled by default
        this.openOnBoot = saved.openOnBoot !== false; // Auto-open when TV powers on

        this.tvOnline = false;
        this.launcherVisible = false;
        this.activeApp = null; // { key, name, appId } when a watched app is foregrounded
        this.stateLabel = this.enabled ? 'Watching TV...' : 'Paused';
        this.lastReturnAt = 0;
        this.snoozeUntil = 0;
        this.lastError = null;
        this.returnCount = 0;

        this.polling = false;
        this.offlineStreak = 0;
        this.exitConfirmTimer = null;
        this.bootReturnTimer = null;
        this.launchGraceUntil = 0;
        this.launchingAppName = null;
        this.scheduleNextTick(300);
    }

    scheduleNextTick(customMs) {
        if (this.timer) {
            clearTimeout(this.timer);
        }
        const delay = typeof customMs === 'number'
            ? customMs
            : (this.enabled && this.activeApp ? CONFIG.pollIntervalActiveMs : CONFIG.pollIntervalIdleMs);
        this.timer = setTimeout(() => this.tick(), delay);
    }

    persist() {
        saveJsonFile(CONFIG.guardianFile, {
            enabled: this.enabled,
            openOnBoot: this.openOnBoot
        });
    }

    setOptions(opts) {
        if (typeof opts.enabled === 'boolean') {
            this.enabled = opts.enabled;
            if (!this.enabled && this.exitConfirmTimer) {
                clearTimeout(this.exitConfirmTimer);
                this.exitConfirmTimer = null;
            }
        }
        if (typeof opts.openOnBoot === 'boolean') {
            this.openOnBoot = opts.openOnBoot;
        }
        this.persist();
        this.updateLabel();
    }

    snooze(ms, reason) {
        this.snoozeUntil = Date.now() + ms;
        if (this.exitConfirmTimer) {
            clearTimeout(this.exitConfirmTimer);
            this.exitConfirmTimer = null;
        }
        if (this.bootReturnTimer) {
            clearTimeout(this.bootReturnTimer);
            this.bootReturnTimer = null;
        }
        this.activeApp = null;
        if (reason) {
            console.log(`[Guardian] Snoozed ${Math.round(ms / 1000)}s (${reason})`);
        }
        this.updateLabel();
    }

    notifyAppLaunching(app) {
        // Give the target app time to open without mistaking the transition for an exit
        if (this.exitConfirmTimer) {
            clearTimeout(this.exitConfirmTimer);
            this.exitConfirmTimer = null;
        }
        if (this.bootReturnTimer) {
            clearTimeout(this.bootReturnTimer);
            this.bootReturnTimer = null;
        }
        this.activeApp = null;
        this.launchGraceUntil = Date.now() + 8000;
        this.launchingAppName = app ? app.name : 'app';
        this.stateLabel = `Opening ${this.launchingAppName}...`;
    }

    updateLabel() {
        if (!this.enabled) {
            this.stateLabel = 'Paused';
            return;
        }
        if (!this.tvOnline) {
            this.stateLabel = 'TV standby / offline';
            return;
        }
        if (Date.now() < this.snoozeUntil) {
            const left = Math.ceil((this.snoozeUntil - Date.now()) / 1000);
            this.stateLabel = `Snoozed (${left}s) for HDMI / TV menu`;
            return;
        }
        if (Date.now() < this.launchGraceUntil && this.launchingAppName) {
            this.stateLabel = `Opening ${this.launchingAppName}...`;
            return;
        }
        if (this.launcherVisible) {
            this.stateLabel = 'Quiet Cinema on screen';
            return;
        }
        if (this.activeApp) {
            this.stateLabel = `In ${this.activeApp.name} — will return on exit`;
            return;
        }
        this.stateLabel = 'Armed · watching for app exit';
    }

    getSnapshot() {
        this.updateLabel();
        return {
            enabled: this.enabled,
            openOnBoot: this.openOnBoot,
            tvOnline: this.tvOnline,
            launcherVisible: this.launcherVisible,
            activeApp: this.activeApp,
            stateLabel: this.stateLabel,
            snoozed: Date.now() < this.snoozeUntil,
            returnCount: this.returnCount,
            lastReturnAt: this.lastReturnAt || null,
            lastError: this.lastError
        };
    }

    async pollForeground() {
        const info = await fetchTvInfo();
        const isAwake = info.reachable && String(info.powerState).toLowerCase() === 'on';
        if (!isAwake) {
            return { awake: false, launcherVisible: false, visibleWatchedApp: null };
        }

        const checks = await Promise.all([
            fetchAppState(CONFIG.launcherAppId),
            ...WATCHED_APPS.map((app) => fetchAppState(app.appId))
        ]);

        const launcherState = checks[0];
        let visibleWatchedApp = null;
        for (let i = 0; i < WATCHED_APPS.length; i += 1) {
            if (checks[i + 1].visible) {
                visibleWatchedApp = WATCHED_APPS[i];
                break;
            }
        }

        return {
            awake: true,
            launcherVisible: launcherState.visible,
            visibleWatchedApp
        };
    }

    async triggerReturn(reason) {
        const now = Date.now();
        if (!this.enabled) return false;
        if (now < this.snoozeUntil) return false;
        if (now < this.launchGraceUntil) return false;
        if (now - this.lastReturnAt < CONFIG.relaunchCooldownMs) return false;

        this.lastReturnAt = now;
        this.stateLabel = 'Returning to Quiet Cinema...';
        console.log(`[Guardian] ${reason} -> reopening Quiet Cinema...`);

        try {
            const res = await launchQuietCinema(this.tvClient);
            this.returnCount += 1;
            this.lastError = null;
            this.launcherVisible = true;
            this.activeApp = null;
            this.updateLabel();
            console.log(`[Guardian] Quiet Cinema reopened via ${res.method}.`);
            return true;
        } catch (err) {
            this.lastError = err.message;
            console.error('[Guardian] Return failed:', err.message);
            this.updateLabel();
            return false;
        }
    }

    scheduleExitConfirmation(exitedApp) {
        if (this.exitConfirmTimer) return;

        this.exitConfirmTimer = setTimeout(async () => {
            this.exitConfirmTimer = null;
            if (!this.enabled || Date.now() < this.snoozeUntil || Date.now() < this.launchGraceUntil) return;

            const snap = await this.pollForeground();
            if (!snap.awake) return;

            // User switched straight to another watched app or is already back on Quiet Cinema
            if (snap.launcherVisible) {
                this.launcherVisible = true;
                this.activeApp = null;
                this.updateLabel();
                return;
            }
            if (snap.visibleWatchedApp) {
                this.activeApp = snap.visibleWatchedApp;
                this.updateLabel();
                return;
            }

            // Confirmed: exited app to Smart Hub / idle screen -> return to Quiet Cinema!
            this.activeApp = null;
            await this.triggerReturn(`Exited ${exitedApp.name}`);
        }, CONFIG.exitConfirmDelayMs);
    }

    async tick() {
        if (this.polling) return;
        this.polling = true;

        try {
            const wasOnline = this.tvOnline;
            const previousApp = this.activeApp;
            const snap = await this.pollForeground();

            if (!snap.awake) {
                this.offlineStreak += 1;
                // Require 3 consecutive failed polls before marking TV offline so transient timeouts
                // don't trigger a false "TV powered on" Auto-Return hijack.
                if (this.offlineStreak >= 3) {
                    this.tvOnline = false;
                    this.launcherVisible = false;
                    this.activeApp = null;
                }
                this.updateLabel();
                return;
            }

            this.offlineStreak = 0;
            this.tvOnline = true;
            this.launcherVisible = snap.launcherVisible;

            const now = Date.now();
            const isSnoozed = now < this.snoozeUntil;
            const inLaunchGrace = now < this.launchGraceUntil;

            // Power-on auto-boot: TV genuinely woke from standby/off
            if (!wasOnline && this.enabled && this.openOnBoot && !isSnoozed && !inLaunchGrace && !snap.launcherVisible && !snap.visibleWatchedApp) {
                if (this.bootReturnTimer) clearTimeout(this.bootReturnTimer);
                this.bootReturnTimer = setTimeout(async () => {
                    this.bootReturnTimer = null;
                    if (!this.enabled || Date.now() < this.snoozeUntil || Date.now() < this.launchGraceUntil) return;
                    const check = await this.pollForeground();
                    if (check.awake && !check.launcherVisible && !check.visibleWatchedApp) {
                        await this.triggerReturn('TV powered on');
                    }
                }, 2200);
            }

            if (snap.visibleWatchedApp) {
                // Respect active snooze (e.g. HDMI/Settings/Smart Hub overlays drawn over a visible app)
                if (isSnoozed) {
                    this.activeApp = snap.visibleWatchedApp;
                    this.updateLabel();
                    return;
                }
                if (this.exitConfirmTimer) {
                    clearTimeout(this.exitConfirmTimer);
                    this.exitConfirmTimer = null;
                }
                if (this.bootReturnTimer) {
                    clearTimeout(this.bootReturnTimer);
                    this.bootReturnTimer = null;
                }
                if (inLaunchGrace) {
                    this.launchGraceUntil = 0;
                    this.launchingAppName = null;
                }
                if (!previousApp || previousApp.appId !== snap.visibleWatchedApp.appId) {
                    console.log(`[Guardian] Active app on TV: ${snap.visibleWatchedApp.name}`);
                    warmSdbConnection();
                    if (this.tvClient && this.tvClient.token && !this.tvClient.connected) {
                        this.tvClient.ensureConnected().catch(() => {});
                    }
                } else {
                    warmSdbConnection();
                }
                this.activeApp = snap.visibleWatchedApp;
            } else if (snap.launcherVisible) {
                if (this.exitConfirmTimer) {
                    clearTimeout(this.exitConfirmTimer);
                    this.exitConfirmTimer = null;
                }
                if (this.bootReturnTimer) {
                    clearTimeout(this.bootReturnTimer);
                    this.bootReturnTimer = null;
                }
                this.activeApp = null;
            } else if (previousApp && this.enabled && !isSnoozed && !inLaunchGrace) {
                // Previously inside a watched app, and now neither that app nor Quiet Cinema is visible!
                this.scheduleExitConfirmation(previousApp);
            }

            this.updateLabel();
        } finally {
            this.polling = false;
            this.scheduleNextTick();
        }
    }
}

function sendWakeOnLan(macAddress) {
    return new Promise((resolve, reject) => {
        const cleanHex = macAddress.replace(/[^0-9a-fA-F]/g, '');
        if (cleanHex.length !== 12) {
            reject(new Error('Invalid TV MAC address'));
            return;
        }
        const macBytes = Buffer.from(cleanHex, 'hex');
        const packet = Buffer.alloc(6 + 16 * 6, 0xff);
        for (let i = 0; i < 16; i += 1) {
            macBytes.copy(packet, 6 + i * 6);
        }

        const udp = dgram.createSocket('udp4');
        let settled = false;
        udp.on('error', (err) => {
            if (!settled) {
                settled = true;
                try { udp.close(); } catch { /* ignore */ }
                reject(err);
            }
        });
        udp.bind(() => {
            if (settled) return;
            udp.setBroadcast(true);
            const parts = CONFIG.tvIp.split('.');
            const broadcastIp = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.255` : '255.255.255.255';
            udp.send(packet, 0, packet.length, 9, broadcastIp, (err) => {
                if (!settled) {
                    settled = true;
                    try { udp.close(); } catch { /* ignore */ }
                    if (err) reject(err);
                    else resolve();
                }
            });
        });
    });
}

function createHttpError(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let totalBytes = 0;
        let done = false;

        const onData = (chunk) => {
            if (done) return;
            totalBytes += chunk.length;
            if (totalBytes > 32768) {
                done = true;
                req.removeListener('data', onData);
                req.removeListener('end', onEnd);
                req.removeListener('error', onError);
                req.destroy();
                reject(createHttpError(413, 'Body too large'));
                return;
            }
            chunks.push(chunk);
        };

        const onEnd = () => {
            if (done) return;
            done = true;
            if (chunks.length === 0) {
                resolve({});
                return;
            }
            try {
                const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    reject(createHttpError(400, 'Expected JSON object'));
                    return;
                }
                resolve(parsed);
            } catch {
                reject(createHttpError(400, 'Invalid JSON'));
            }
        };

        const onError = (err) => {
            if (done) return;
            done = true;
            reject(createHttpError(400, err.message || 'Request stream error'));
        };

        req.on('data', onData);
        req.on('end', onEnd);
        req.on('error', onError);
    });
}

function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

const tv = new SamsungTvClient();
const guardian = new LauncherGuardian(tv);
const indexHtmlPath = path.join(__dirname, 'index.html');

const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/') {
        try {
            const html = fs.readFileSync(indexHtmlPath, 'utf8');
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(html);
        } catch (err) {
            sendJson(res, 500, { error: err.message });
        }
        return;
    }

    if (req.method === 'GET' && urlPath === '/api/status') {
        const info = await fetchTvInfo();
        sendJson(res, 200, {
            tvIp: CONFIG.tvIp,
            launcherAppId: CONFIG.launcherAppId,
            connected: tv.connected && tv.authenticated,
            hasToken: !!tv.token,
            lastEvent: tv.lastEvent,
            lastError: tv.lastError,
            apps: APPS,
            info,
            guardian: guardian.getSnapshot()
        });
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/guardian') {
        try {
            const body = await readJsonBody(req);
            if (typeof body.snoozeSeconds === 'number' && body.snoozeSeconds > 0) {
                guardian.snooze(body.snoozeSeconds * 1000, 'manual snooze');
            }
            guardian.setOptions(body);
            sendJson(res, 200, { ok: true, guardian: guardian.getSnapshot() });
        } catch (err) {
            sendJson(res, err.status || 400, { ok: false, error: err.message });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/open-launcher') {
        try {
            const result = await launchQuietCinema(tv);
            sendJson(res, 200, { ok: true, method: result.method });
        } catch (err) {
            sendJson(res, 502, { ok: false, error: err.message });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/pair') {
        try {
            await tv.ensureConnected();
            sendJson(res, 200, { ok: true, hasToken: !!tv.token });
        } catch (err) {
            sendJson(res, 502, { ok: false, error: err.message });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/launch') {
        try {
            const body = await readJsonBody(req);
            const match = WATCHED_APPS.find((a) => a.key === body.key || a.appId === body.appId);
            const appId = match ? match.appId : String(body.appId || '').trim();
            const actionType = match ? match.actionType : (body.actionType || 'DEEP_LINK');

            if (!appId) {
                sendJson(res, 400, { ok: false, error: 'Missing appId' });
                return;
            }
            guardian.notifyAppLaunching(match || { name: appId });
            await tv.launchApp(appId, actionType);
            sendJson(res, 200, { ok: true, appId, name: match ? match.name : appId });
        } catch (err) {
            sendJson(res, err.status || 502, { ok: false, error: err.message });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/key') {
        try {
            const body = await readJsonBody(req);
            const key = String(body.key || '').trim();
            if (!/^KEY_[A-Z0-9_]+$/.test(key)) {
                sendJson(res, 400, { ok: false, error: 'Invalid key name' });
                return;
            }
            // If user explicitly taps HDMI, Settings, or Smart Hub Home on the web remote, snooze Guardian briefly
            if (key === 'KEY_SOURCE' || key === 'KEY_HOME' || key === 'KEY_MENU') {
                guardian.snooze(45000, `remote ${key}`);
            }
            await tv.sendKey(key);
            sendJson(res, 200, { ok: true, key });
        } catch (err) {
            sendJson(res, err.status || 502, { ok: false, error: err.message });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/text') {
        try {
            const body = await readJsonBody(req);
            const text = String(body.text || '');
            if (!text) {
                sendJson(res, 400, { ok: false, error: 'Empty text' });
                return;
            }
            await tv.sendText(text);
            sendJson(res, 200, { ok: true });
        } catch (err) {
            sendJson(res, err.status || 502, { ok: false, error: err.message });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/api/wake') {
        try {
            await sendWakeOnLan(CONFIG.tvMac);
            sendJson(res, 200, { ok: true });
        } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
        }
        return;
    }

    sendJson(res, 404, { error: 'Not found' });
});

server.listen(CONFIG.port, '0.0.0.0', () => {
    console.log('');
    console.log('  Quiet Cinema Remote + Launcher Guardian is running:');
    console.log(`  • On this Mac:     http://localhost:${CONFIG.port}`);
    console.log(`  • On your phone:   http://10.0.0.29:${CONFIG.port}`);
    console.log(`  • Target TV:       ${CONFIG.tvIp} (SDB :${CONFIG.tvSdbPort})`);
    console.log(`  • Launcher App ID: ${CONFIG.launcherAppId}`);
    console.log(`  • Auto-Return:     ${guardian.enabled ? 'ENABLED' : 'PAUSED'}`);
    console.log('');
});

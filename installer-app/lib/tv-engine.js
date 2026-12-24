'use strict';

/**
 * Consumer TV Engine — Discovery, SDB, Signing & Installation
 *
 * Completely independent of Tizen Studio:
 *   - Uses bundled `sdb` binary (with fallback to local Tizen SDK `sdb` during dev)
 *   - Uses pure-Node `wgt-signer.js` + `samsung-cert.js` to sign the bundled unsigned .wgt
 *   - Stores saved home TVs in userDataDir/home-tvs.json
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const net = require('net');
const dgram = require('dgram');
const { execFile } = require('child_process');
const { signWgtFile } = require('./wgt-signer');
const { loadSigningMaterials, loadCertMeta } = require('./samsung-cert');

const DEFAULT_SDB_PORT = 26101;
const TV_HTTP_PORT = 8001;
const REMOTE_WGT = '/home/owner/share/tmp/sdk_tools/QuietCinema.wgt';
const APP_ID = 'qyewUk8LBl.MyProject';

function execFileAsync(bin, args, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
            const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
            if (err) {
                reject(new Error(combined || err.message));
                return;
            }
            resolve({ stdout: (stdout || '').trim(), stderr: (stderr || '').trim(), combined });
        });
    });
}

function findExecutable(candidates) {
    for (const c of candidates) {
        if (!c) continue;
        try {
            fs.accessSync(c, fs.constants.X_OK);
            return c;
        } catch {
            // Try next
        }
    }
    return null;
}

function resolveSdbBinary(appRootDir) {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const platKey = `${process.platform}-${process.arch}`;
    const home = os.homedir();
    const resPath = process.resourcesPath || '';
    return findExecutable([
        process.env.SDB_BIN,
        resPath && path.join(resPath, 'bin', platKey, `sdb${ext}`),
        resPath && path.join(resPath, 'bin', process.platform, `sdb${ext}`),
        resPath && path.join(resPath, 'bin', `sdb${ext}`),
        path.join(appRootDir, 'bin', platKey, `sdb${ext}`),
        path.join(appRootDir, 'bin', process.platform, `sdb${ext}`),
        path.join(appRootDir, 'bin', `sdb${ext}`),
        path.join(home, '.tizen-extension-platform/server/sdktools/data/tools', `sdb${ext}`),
        path.join(home, 'tizen-studio/tools', `sdb${ext}`)
    ]);
}

function resolveUnsignedWgt(appRootDir) {
    const resPath = process.resourcesPath || '';
    const candidates = [
        resPath && path.join(resPath, 'assets'),
        path.join(appRootDir, 'assets'),
        path.resolve(appRootDir, '..', 'dist')
    ].filter(Boolean);
    for (const dir of candidates) {
        if (!fs.existsSync(dir)) continue;
        const files = fs.readdirSync(dir).filter((f) => f.endsWith('.wgt')).sort().reverse();
        if (files.length > 0) {
            let version = '2.0.3';
            const manifestPath = path.join(dir, 'release.json');
            if (fs.existsSync(manifestPath)) {
                try {
                    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
                    if (m.version) version = m.version;
                } catch { /* ignore */ }
            }
            return { wgtPath: path.join(dir, files[0]), version };
        }
    }
    return null;
}

function decodeHtmlEntities(str) {
    return String(str || '')
        .replace(/&quot;/gi, '"')
        .replace(/&amp;/gi, '&')
        .replace(/&apos;|&#0*39;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
}

function getLocalLanInterfaces() {
    const ifaces = os.networkInterfaces();
    const results = [];
    for (const [name, addrs] of Object.entries(ifaces)) {
        if (!Array.isArray(addrs)) continue;
        for (const addr of addrs) {
            if (addr.family !== 'IPv4' || addr.internal) continue;
            if (addr.address.startsWith('169.254.')) continue;
            const octets = addr.address.split('.');
            if (octets.length !== 4) continue;
            results.push({
                iface: name,
                ip: addr.address,
                prefix24: `${octets[0]}.${octets[1]}.${octets[2]}`
            });
        }
    }
    results.sort((a, b) => {
        const score = (x) => (x.iface === 'en0' ? 0 : x.iface.startsWith('en') ? 1 : 2);
        return score(a) - score(b);
    });
    return results;
}

function isPrivateIpv4(ip) {
    return /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
}

function probePortOpen(ip, port, timeoutMs = 320) {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        let settled = false;
        const done = (open) => {
            if (settled) return;
            settled = true;
            socket.destroy();
            resolve(open);
        };
        socket.setTimeout(timeoutMs);
        socket.once('connect', () => done(true));
        socket.once('timeout', () => done(false));
        socket.once('error', () => done(false));
        socket.connect(port, ip);
    });
}

function fetchSamsungTvRestInfo(ip, timeoutMs = 1500) {
    return new Promise((resolve) => {
        const req = http.get(
            { host: ip, port: TV_HTTP_PORT, path: '/api/v2/', timeout: timeoutMs },
            (res) => {
                let raw = '';
                res.on('data', (c) => { raw += c; });
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 400) return resolve(null);
                    try {
                        const json = JSON.parse(raw);
                        if (!json || !json.device) return resolve(null);
                        const dev = json.device;
                        const cleaned = decodeHtmlEntities(dev.name || json.name || '').replace(/^\[TV\]\s*/i, '').trim();
                        resolve({
                            reachable: true,
                            ip,
                            name: cleaned || `Samsung TV (${ip})`,
                            modelName: dev.modelName || '',
                            mac: dev.wifiMac || dev.mac || '',
                            powerState: dev.PowerState || 'on',
                            developerMode: String(dev.developerMode || '') === '1',
                            developerIP: (dev.developerIP || '').trim()
                        });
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

function discoverSsdpIps(timeoutMs = 1200) {
    return new Promise((resolve) => {
        const found = new Set();
        const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        let closed = false;
        const finish = () => {
            if (closed) return;
            closed = true;
            try { socket.close(); } catch { /* ignore */ }
            resolve(Array.from(found));
        };
        socket.on('error', finish);
        socket.on('message', (msg, rinfo) => {
            if (/samsung|tizen|dial-multiscreen/i.test(msg.toString('utf8')) && rinfo && rinfo.address) {
                found.add(rinfo.address);
            }
        });
        socket.bind(() => {
            const payload = Buffer.from([
                'M-SEARCH * HTTP/1.1',
                'HOST: 239.255.255.250:1900',
                'MAN: "ssdp:discover"',
                'MX: 1',
                'ST: urn:samsung.com:device:RemoteControlReceiver:1',
                '',
                ''
            ].join('\r\n'));
            try { socket.send(payload, 0, payload.length, 1900, '239.255.255.250'); } catch { /* ignore */ }
            setTimeout(finish, timeoutMs);
        });
    });
}

async function mapWithConcurrency(items, limit, worker) {
    const out = new Array(items.length);
    let idx = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (idx < items.length) {
            const cur = idx++;
            out[cur] = await worker(items[cur], cur);
        }
    }));
    return out;
}

class TvEngine {
    constructor({ appRootDir, userDataDir }) {
        this.appRootDir = appRootDir;
        this.userDataDir = userDataDir;
        this.registryPath = path.join(userDataDir, 'home-tvs.json');
        this.liveCache = new Map();
    }

    loadSavedTvs() {
        try {
            const parsed = JSON.parse(fs.readFileSync(this.registryPath, 'utf8'));
            return Array.isArray(parsed.tvs) ? parsed.tvs : [];
        } catch {
            return [];
        }
    }

    saveTvs(tvs) {
        fs.mkdirSync(this.userDataDir, { recursive: true });
        fs.writeFileSync(this.registryPath, JSON.stringify({ tvs }, null, 2) + '\n', 'utf8');
    }

    upsertTv(entry) {
        const tvs = this.loadSavedTvs();
        const idx = tvs.findIndex((t) => t.ip === entry.ip || (entry.duid && t.duid === entry.duid));
        const clean = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined && v !== ''));
        if (idx >= 0) tvs[idx] = { ...tvs[idx], ...clean };
        else tvs.push({ port: DEFAULT_SDB_PORT, ...clean });
        this.saveTvs(tvs);
        return tvs;
    }

    async scanTvs() {
        const localIfaces = getLocalLanInterfaces();
        const localIps = localIfaces.map((x) => x.ip);
        const savedTvs = this.loadSavedTvs();
        const candidates = new Set(savedTvs.map((t) => t.ip).filter(Boolean));

        const ssdpPromise = discoverSsdpIps(1200);
        const prefixes = Array.from(new Set(localIfaces.filter((x) => isPrivateIpv4(x.ip)).map((x) => x.prefix24)));
        const myIps = new Set(localIps);
        const subnetIps = [];
        for (const p of prefixes) {
            for (let h = 1; h <= 254; h += 1) {
                const ip = `${p}.${h}`;
                if (!myIps.has(ip)) subnetIps.push(ip);
            }
        }

        const open = await mapWithConcurrency(subnetIps, 64, (ip) => probePortOpen(ip, TV_HTTP_PORT, 320));
        for (let i = 0; i < subnetIps.length; i += 1) {
            if (open[i]) candidates.add(subnetIps[i]);
        }
        for (const ip of await ssdpPromise) candidates.add(ip);

        const list = Array.from(candidates);
        const infos = await mapWithConcurrency(list, 16, (ip) => fetchSamsungTvRestInfo(ip, 1500));

        this.liveCache.clear();
        for (let i = 0; i < list.length; i += 1) {
            if (infos[i]) this.liveCache.set(list[i], infos[i]);
        }

        return this.getMergedDevices();
    }

    getMergedDevices() {
        const localIps = getLocalLanInterfaces().map((x) => x.ip);
        const saved = this.loadSavedTvs();
        const certMeta = loadCertMeta(this.userDataDir);
        const seen = new Set();
        const devices = [];

        const makeRecord = (base, live, isSaved) => {
            const reachable = Boolean(live && live.reachable);
            const devMode = Boolean(live && live.developerMode);
            const devIp = (live && live.developerIP) || '';
            const ipMismatch = reachable && devMode && devIp && localIps.length > 0 && !localIps.includes(devIp);
            let readiness = 'unchecked';
            if (live) {
                if (!reachable) readiness = 'offline';
                else if (!devMode) readiness = 'dev_off';
                else if (ipMismatch) readiness = 'ip_mismatch';
                else readiness = 'ready';
            }
            const duid = base.duid || '';
            return {
                saved: isSaved,
                alias: base.alias || (live && live.name) || base.ip,
                ip: base.ip,
                port: Number(base.port) || DEFAULT_SDB_PORT,
                mac: (live && live.mac) || base.mac || '',
                modelName: (live && live.modelName) || base.modelName || '',
                duid,
                platformVersion: base.platformVersion || '',
                lastDeployedVersion: base.lastDeployedVersion || '',
                lastDeployedAt: base.lastDeployedAt || '',
                reachable,
                developerMode: devMode,
                developerIP: devIp,
                ipMismatch,
                readiness,
                certCoversDuid: Boolean(certMeta.ready && duid && certMeta.duids.includes(duid))
            };
        };

        for (const s of saved) {
            seen.add(s.ip);
            devices.push(makeRecord(s, this.liveCache.get(s.ip), true));
        }
        for (const [ip, live] of this.liveCache.entries()) {
            if (seen.has(ip)) continue;
            devices.push(makeRecord({ alias: live.name, ip }, live, false));
        }
        return devices;
    }

    async inspectTvSdb(ip, port = DEFAULT_SDB_PORT) {
        const sdbBin = resolveSdbBinary(this.appRootDir);
        if (!sdbBin) throw new Error('SDB bridge binary not found in this installer.');

        // Check TV HTTP status first so we can give an exact, human-readable reason if SDB can't connect
        const live = await fetchSamsungTvRestInfo(ip, 1800);
        if (live) this.liveCache.set(ip, live);
        const localIps = getLocalLanInterfaces().map((x) => x.ip);

        if (!live) {
            throw new Error(`Could not reach ${ip}. Make sure your TV is turned on (not in standby) and on the same Wi-Fi.`);
        }
        if (!live.developerMode) {
            throw new Error(`Developer Mode is OFF on "${live.name}". Open Apps → type 12345 → turn Developer Mode ON → restart TV.`);
        }
        if (live.developerIP && localIps.length > 0 && !localIps.includes(live.developerIP)) {
            throw new Error(`"${live.name}" has Host PC IP set to ${live.developerIP}, but this computer is ${localIps[0]}. Update it in Apps → 12345 and restart TV.`);
        }

        const target = `${ip}:${port}`;
        let conn = null;
        try {
            conn = await execFileAsync(sdbBin, ['connect', target], 8000);
        } catch {
            // Clear stale SDB socket and retry once
            try { await execFileAsync(sdbBin, ['disconnect', target], 3000); } catch { /* ignore */ }
            try {
                conn = await execFileAsync(sdbBin, ['connect', target], 8000);
            } catch {
                throw new Error(`"${live.name}" is online, but refused the SDB connection on port ${port}. Hold the TV Power button for 4 seconds to restart it, then try again.`);
            }
        }

        if (!conn || !/connected to|already connected/i.test(conn.combined)) {
            throw new Error(`Could not connect to "${live.name}". Hold the TV Power button for 4 seconds to restart it, then try again.`);
        }

        let duid = '';
        let platformVersion = '';
        let modelName = '';
        try {
            const cap = await execFileAsync(sdbBin, ['-s', target, 'capability'], 6000);
            duid = (cap.combined.match(/^duid:(.+)$/im) || [])[1]?.trim() || '';
            platformVersion = (cap.combined.match(/^platform_version:(.+)$/im) || [])[1]?.trim() || '';
            modelName = (cap.combined.match(/^model_name:(.+)$/im) || [])[1]?.trim() || '';
        } catch { /* fallback */ }

        if (!duid) {
            try {
                const out = await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'getduid'], 6000);
                duid = out.stdout.replace(/^.*duid[:=\s]*/i, '').trim().split(/\s+/)[0] || '';
            } catch { /* ignore */ }
        }

        this.upsertTv({
            ip,
            port,
            alias: live.name || ip,
            mac: live.mac || '',
            modelName: modelName || live.modelName || '',
            duid,
            platformVersion
        });

        return { duid, platformVersion, modelName };
    }

    async installToTv(ip, onProgress) {
        const emit = (stage, message) => {
            if (typeof onProgress === 'function') onProgress({ stage, message, ip });
        };

        const sdbBin = resolveSdbBinary(this.appRootDir);
        if (!sdbBin) throw new Error('SDB bridge binary is missing from this installer.');

        const pkg = resolveUnsignedWgt(this.appRootDir);
        if (!pkg) throw new Error('Quiet Cinema app package (.wgt) is missing.');

        const certs = loadSigningMaterials(this.userDataDir);
        if (!certs) throw new Error('NEEDS_CERT: Please sign in with your Samsung Account first.');

        emit('connect', 'Connecting to your TV...');
        const sdbInfo = await this.inspectTvSdb(ip);

        emit('sign', `Signing Quiet Cinema v${pkg.version} for your TV...`);
        const signedPath = path.join(this.userDataDir, 'QuietCinema-signed.wgt');
        signWgtFile(pkg.wgtPath, signedPath, certs);

        const target = `${ip}:${DEFAULT_SDB_PORT}`;
        try {
            await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'was_kill', APP_ID], 5000);
        } catch { /* not running */ }

        emit('push', 'Sending Quiet Cinema to your TV...');
        const pushRes = await execFileAsync(sdbBin, ['-s', target, 'push', signedPath, REMOTE_WGT], 30000);
        if (/\berror\b|\bfailed\b/i.test(pushRes.combined)) {
            throw new Error(`Could not send app to TV: ${pushRes.combined}`);
        }

        emit('install', 'Installing on your TV...');
        let installRes = await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'vd_appinstall', APP_ID, REMOTE_WGT], 45000);

        // If an older copy signed by a different author certificate is already on the TV, uninstall it and retry once
        if (!/install completed/i.test(installRes.combined) && /author.*not match|different.*signature|error\s*-12|error\s*-11/i.test(installRes.combined)) {
            emit('install', 'Replacing previous version on TV...');
            try {
                await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'vd_appuninstall', APP_ID], 20000);
            } catch { /* ignore if not installed */ }
            installRes = await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'vd_appinstall', APP_ID, REMOTE_WGT], 45000);
        }

        if (!/install completed/i.test(installRes.combined)) {
            if (/error\s*-12|certificate|signature|duid/i.test(installRes.combined)) {
                throw new Error(`Samsung TV rejected the certificate for ${sdbInfo.duid}. Go back to Step 3 and click "Sign in with Samsung" to refresh it. (${installRes.combined.replace(/\s+/g, ' ').slice(0, 140)})`);
            }
            throw new Error(`TV install error: ${installRes.combined}`);
        }

        try {
            await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'rmfile', REMOTE_WGT], 5000);
        } catch { /* optional */ }

        emit('launch', 'Launching Quiet Cinema on your TV...');
        await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'was_execute', APP_ID], 12000);

        this.upsertTv({
            ip,
            duid: sdbInfo.duid,
            platformVersion: sdbInfo.platformVersion,
            lastDeployedVersion: pkg.version,
            lastDeployedAt: new Date().toISOString()
        });

        emit('done', `Quiet Cinema v${pkg.version} is live on your TV!`);
        return { version: pkg.version, duid: sdbInfo.duid };
    }

    async launchOnTv(ip) {
        const sdbBin = resolveSdbBinary(this.appRootDir);
        const target = `${ip}:${DEFAULT_SDB_PORT}`;
        await execFileAsync(sdbBin, ['connect', target], 8000);
        await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'was_execute', APP_ID], 10000);
    }

    async checkLatestRelease(githubRepo) {
        if (!githubRepo) return null;
        return new Promise((resolve) => {
            const req = https.get(
                {
                    hostname: 'api.github.com',
                    path: `/repos/${githubRepo}/releases/latest`,
                    headers: { 'User-Agent': 'QuietCinemaInstaller' },
                    timeout: 5000
                },
                (res) => {
                    let raw = '';
                    res.on('data', (c) => { raw += c; });
                    res.on('end', () => {
                        if (res.statusCode !== 200) return resolve(null);
                        try {
                            const j = JSON.parse(raw);
                            resolve({ tag: j.tag_name, url: j.html_url, notes: j.body || '' });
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
}

module.exports = {
    TvEngine,
    getLocalLanInterfaces,
    resolveSdbBinary,
    resolveUnsignedWgt
};

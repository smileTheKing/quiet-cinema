#!/usr/bin/env node
'use strict';

/**
 * Quiet Cinema — Interactive Home TV Installer & Multi-TV Deployer
 *
 * Zero-dependency Node.js wizard for Samsung Tizen TVs on your home network:
 *   • Auto-discovers Samsung Tizen TVs via LAN subnet scan + SSDP + saved registry
 *   • Checks Developer Mode & Host PC IP match against this Mac's current LAN IP
 *   • Connects via SDB, extracts each TV's real Tizen DUID & model info
 *   • Manages signing profiles & guides Samsung Distributor Certificate (DUID) setup
 *   • Builds & signs once per profile, then deploys & launches to 1 or multiple TVs
 *   • Saves home TVs in home-tvs.json for fast one-command updates (--all / --tv)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const dgram = require('dgram');
const readline = require('readline/promises');
const { execFile, spawnSync } = require('child_process');

const ROOT_DIR = __dirname;
const PROJECT_DIR = path.join(ROOT_DIR, 'MyProject');
const CONFIG_XML_PATH = path.join(PROJECT_DIR, 'config.xml');
const WGT_PATH = path.join(PROJECT_DIR, 'Debug', 'MyProject.wgt');
const REGISTRY_PATH = path.join(ROOT_DIR, 'home-tvs.json');
const REMOTE_WGT = '/home/owner/share/tmp/sdk_tools/MyProject.wgt';
const DEFAULT_SDB_PORT = 26101;
const TV_HTTP_PORT = 8001;

/* ---------- ANSI Styling ---------- */

const IS_TTY = Boolean(process.stdout.isTTY);
const C = {
    reset: IS_TTY ? '\x1b[0m' : '',
    bold: IS_TTY ? '\x1b[1m' : '',
    dim: IS_TTY ? '\x1b[2m' : '',
    red: IS_TTY ? '\x1b[31m' : '',
    green: IS_TTY ? '\x1b[32m' : '',
    yellow: IS_TTY ? '\x1b[33m' : '',
    blue: IS_TTY ? '\x1b[34m' : '',
    cyan: IS_TTY ? '\x1b[36m' : '',
    white: IS_TTY ? '\x1b[37m' : ''
};

function fmt(color, text) {
    return `${color}${text}${C.reset}`;
}

function printBanner(appMeta) {
    console.log('');
    console.log(fmt(C.bold + C.cyan, '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
    console.log(fmt(C.bold + C.white, `  ${appMeta.name} — Home TV Installer`) + fmt(C.dim, `  v${appMeta.version} (${appMeta.appId})`));
    console.log(fmt(C.bold + C.cyan, '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
    console.log('');
}

function section(title) {
    console.log('');
    console.log(fmt(C.bold + C.cyan, `==> ${title}`));
}

function ok(msg) {
    console.log(`  ${fmt(C.green, '✔')} ${msg}`);
}

function warn(msg) {
    console.log(`  ${fmt(C.yellow, '▲')} ${msg}`);
}

function fail(msg) {
    console.log(`  ${fmt(C.red, '✖')} ${msg}`);
}

function info(msg) {
    console.log(`  ${fmt(C.dim, '•')} ${msg}`);
}

/* ---------- Project & SDK Discovery ---------- */

function readAppMetadata() {
    const fallback = {
        name: 'Quiet Cinema',
        version: '0.0.0',
        appId: 'qyewUk8LBl.MyProject',
        packageId: 'qyewUk8LBl'
    };
    try {
        const xml = fs.readFileSync(CONFIG_XML_PATH, 'utf8');
        const nameMatch = xml.match(/<name>([^<]+)<\/name>/i);
        const verMatch = xml.match(/<widget\b[^>]*\bversion="([^"]+)"/i);
        const appMatch = xml.match(/<tizen:application\b[^>]*\bid="([^"]+)"/i);
        const pkgMatch = xml.match(/<tizen:application\b[^>]*\bpackage="([^"]+)"/i);
        return {
            name: nameMatch ? nameMatch[1].trim() : fallback.name,
            version: verMatch ? verMatch[1].trim() : fallback.version,
            appId: appMatch ? appMatch[1].trim() : fallback.appId,
            packageId: pkgMatch ? pkgMatch[1].trim() : fallback.packageId
        };
    } catch {
        return fallback;
    }
}

function findExecutable(candidates) {
    for (const candidate of candidates) {
        if (!candidate) continue;
        try {
            fs.accessSync(candidate, fs.constants.X_OK);
            return candidate;
        } catch {
            // Try next candidate
        }
    }
    return null;
}

function resolveSdkTools() {
    const home = os.homedir();
    const tzBin = findExecutable([
        process.env.TZ_BIN,
        path.join(home, '.tizen-extension-platform/server/sdktools/data/tools/tizen-core/tz'),
        path.join(home, 'tizen-studio/tools/tizen-core/tz')
    ]);
    const tizenBin = findExecutable([
        process.env.TIZEN_BIN,
        path.join(home, 'tizen-studio/tools/ide/bin/tizen')
    ]);
    const sdbBin = findExecutable([
        process.env.SDB_BIN,
        path.join(home, '.tizen-extension-platform/server/sdktools/data/tools/sdb'),
        path.join(home, 'tizen-studio/tools/sdb')
    ]);
    return { tzBin, tizenBin, sdbBin };
}

function execFileAsync(bin, args, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
            const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
            if (err) {
                const wrapped = new Error(combined || err.message);
                wrapped.stdout = stdout || '';
                wrapped.stderr = stderr || '';
                wrapped.code = err.code;
                reject(wrapped);
                return;
            }
            resolve({ stdout: (stdout || '').trim(), stderr: (stderr || '').trim(), combined });
        });
    });
}

function copyToClipboard(text) {
    if (process.platform !== 'darwin') return false;
    try {
        const res = spawnSync('pbcopy', [], { input: String(text), encoding: 'utf8' });
        return res.status === 0;
    } catch {
        return false;
    }
}

/* ---------- Local Registry (home-tvs.json) ---------- */

function loadRegistry() {
    try {
        const raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
            return {
                defaultProfile: parsed.defaultProfile || '',
                verifiedDuidsByProfile: parsed.verifiedDuidsByProfile && typeof parsed.verifiedDuidsByProfile === 'object'
                    ? parsed.verifiedDuidsByProfile
                    : {},
                tvs: Array.isArray(parsed.tvs) ? parsed.tvs : []
            };
        }
    } catch {
        // Fresh registry
    }
    return {
        defaultProfile: '',
        verifiedDuidsByProfile: {},
        tvs: []
    };
}

function saveRegistry(reg) {
    const clean = {
        defaultProfile: reg.defaultProfile || '',
        verifiedDuidsByProfile: reg.verifiedDuidsByProfile || {},
        tvs: (reg.tvs || []).map((tv) => ({
            alias: tv.alias || tv.name || tv.ip,
            ip: tv.ip,
            port: Number(tv.port) || DEFAULT_SDB_PORT,
            mac: tv.mac || '',
            modelName: tv.modelName || '',
            duid: tv.duid || '',
            platformVersion: tv.platformVersion || '',
            signingProfile: tv.signingProfile || '',
            lastDeployedAt: tv.lastDeployedAt || '',
            lastDeployedVersion: tv.lastDeployedVersion || ''
        }))
    };
    fs.writeFileSync(REGISTRY_PATH, JSON.stringify(clean, null, 2) + '\n', 'utf8');
}

function upsertRegistryTv(reg, entry) {
    const idx = reg.tvs.findIndex((t) =>
        (entry.duid && t.duid && t.duid === entry.duid) ||
        (entry.mac && t.mac && t.mac.toLowerCase() === entry.mac.toLowerCase()) ||
        t.ip === entry.ip
    );
    if (idx >= 0) {
        reg.tvs[idx] = {
            ...reg.tvs[idx],
            ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined && v !== ''))
        };
    } else {
        reg.tvs.push({
            alias: entry.alias || entry.name || entry.ip,
            ip: entry.ip,
            port: Number(entry.port) || DEFAULT_SDB_PORT,
            mac: entry.mac || '',
            modelName: entry.modelName || '',
            duid: entry.duid || '',
            platformVersion: entry.platformVersion || '',
            signingProfile: entry.signingProfile || '',
            lastDeployedAt: entry.lastDeployedAt || '',
            lastDeployedVersion: entry.lastDeployedVersion || ''
        });
    }
}

function isDuidVerifiedForProfile(reg, profile, duid) {
    if (!profile || !duid) return false;
    const list = reg.verifiedDuidsByProfile[profile];
    return Array.isArray(list) && list.includes(duid);
}

function markDuidVerifiedForProfile(reg, profile, duid) {
    if (!profile || !duid) return;
    if (!Array.isArray(reg.verifiedDuidsByProfile[profile])) {
        reg.verifiedDuidsByProfile[profile] = [];
    }
    if (!reg.verifiedDuidsByProfile[profile].includes(duid)) {
        reg.verifiedDuidsByProfile[profile].push(duid);
    }
}

/* ---------- Network & Samsung TV Auto-Discovery ---------- */

function getLocalLanInterfaces() {
    const ifaces = os.networkInterfaces();
    const results = [];
    for (const [name, addrs] of Object.entries(ifaces)) {
        if (!Array.isArray(addrs)) continue;
        for (const addr of addrs) {
            if (addr.family !== 'IPv4' || addr.internal) continue;
            // Skip link-local 169.254.x.x
            if (addr.address.startsWith('169.254.')) continue;
            const octets = addr.address.split('.');
            if (octets.length !== 4) continue;
            results.push({
                iface: name,
                ip: addr.address,
                netmask: addr.netmask,
                prefix24: `${octets[0]}.${octets[1]}.${octets[2]}`
            });
        }
    }
    // Prefer en0 / Wi-Fi / private LANs first
    results.sort((a, b) => {
        const score = (x) => (x.iface === 'en0' ? 0 : x.iface.startsWith('en') ? 1 : 2);
        return score(a) - score(b);
    });
    return results;
}

function isPrivateIpv4(ip) {
    return /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
}

function probePortOpen(ip, port, timeoutMs = 350) {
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

function decodeHtmlEntities(str) {
    return String(str || '')
        .replace(/&quot;/gi, '"')
        .replace(/&amp;/gi, '&')
        .replace(/&apos;|&#0*39;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
}

function fetchSamsungTvRestInfo(ip, timeoutMs = 1500) {
    return new Promise((resolve) => {
        const req = http.get(
            { host: ip, port: TV_HTTP_PORT, path: '/api/v2/', timeout: timeoutMs },
            (res) => {
                let raw = '';
                res.on('data', (chunk) => { raw += chunk; });
                res.on('end', () => {
                    if (res.statusCode && res.statusCode >= 400) {
                        resolve(null);
                        return;
                    }
                    try {
                        const json = JSON.parse(raw);
                        if (!json || typeof json !== 'object' || !json.device) {
                            resolve(null);
                            return;
                        }
                        const dev = json.device;
                        const cleanedName = decodeHtmlEntities(dev.name || json.name || '')
                            .replace(/^\[TV\]\s*/i, '')
                            .trim();
                        resolve({
                            reachable: true,
                            ip,
                            name: cleanedName || `Samsung TV (${ip})`,
                            rawName: dev.name || json.name || '',
                            modelName: dev.modelName || '',
                            os: dev.OS || '',
                            powerState: dev.PowerState || 'on',
                            mac: dev.wifiMac || dev.mac || '',
                            developerMode: String(dev.developerMode || '') === '1',
                            developerIP: (dev.developerIP || '').trim(),
                            restId: dev.duid || dev.id || ''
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

function discoverSsdpIps(timeoutMs = 1400) {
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
            const text = msg.toString('utf8');
            if (/samsung|tizen|dial-multiscreen/i.test(text) && rinfo && rinfo.address) {
                found.add(rinfo.address);
            }
        });

        socket.bind(() => {
            const targets = [
                'urn:samsung.com:device:RemoteControlReceiver:1',
                'urn:dial-multiscreen-org:service:dial:1'
            ];
            for (const st of targets) {
                const payload = Buffer.from([
                    'M-SEARCH * HTTP/1.1',
                    'HOST: 239.255.255.250:1900',
                    'MAN: "ssdp:discover"',
                    'MX: 1',
                    `ST: ${st}`,
                    '',
                    ''
                ].join('\r\n'));
                try {
                    socket.send(payload, 0, payload.length, 1900, '239.255.255.250');
                } catch {
                    // Multicast may be unavailable
                }
            }
            setTimeout(finish, timeoutMs);
        });
    });
}

async function mapWithConcurrency(items, limit, worker) {
    const results = new Array(items.length);
    let cursor = 0;
    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) {
            const i = cursor++;
            results[i] = await worker(items[i], i);
        }
    });
    await Promise.all(runners);
    return results;
}

async function discoverHomeTvs(registry, localIfaces) {
    const candidateIps = new Set();

    // 1. Saved TVs from registry
    for (const saved of registry.tvs) {
        if (saved.ip) candidateIps.add(saved.ip);
    }

    // 2. SSDP discovery (parallel with subnet scan)
    const ssdpPromise = discoverSsdpIps(1400);

    // 3. Fast parallel TCP probe of port 8001 across private /24 home subnets
    const privatePrefixes = Array.from(new Set(
        localIfaces.filter((x) => isPrivateIpv4(x.ip)).map((x) => x.prefix24)
    ));
    const localIpSet = new Set(localIfaces.map((x) => x.ip));
    const subnetIps = [];
    for (const prefix of privatePrefixes) {
        for (let host = 1; host <= 254; host += 1) {
            const ip = `${prefix}.${host}`;
            if (!localIpSet.has(ip)) subnetIps.push(ip);
        }
    }

    const openFlags = await mapWithConcurrency(subnetIps, 64, (ip) => probePortOpen(ip, TV_HTTP_PORT, 350));
    for (let i = 0; i < subnetIps.length; i += 1) {
        if (openFlags[i]) candidateIps.add(subnetIps[i]);
    }

    const ssdpIps = await ssdpPromise;
    for (const ip of ssdpIps) candidateIps.add(ip);

    // Query /api/v2/ on every candidate IP in parallel
    const ipList = Array.from(candidateIps);
    const liveInfos = await mapWithConcurrency(ipList, 16, (ip) => fetchSamsungTvRestInfo(ip, 1500));

    const byIp = new Map();
    for (let i = 0; i < ipList.length; i += 1) {
        if (liveInfos[i]) {
            byIp.set(ipList[i], liveInfos[i]);
        }
    }

    // Merge discovered live TVs with saved registry metadata
    const merged = [];
    const seenIps = new Set();

    for (const [ip, live] of byIp.entries()) {
        seenIps.add(ip);
        const saved = registry.tvs.find((t) =>
            t.ip === ip || (live.mac && t.mac && t.mac.toLowerCase() === live.mac.toLowerCase())
        );
        merged.push({
            alias: (saved && saved.alias) || live.name,
            name: live.name,
            ip,
            port: (saved && saved.port) || DEFAULT_SDB_PORT,
            mac: live.mac || (saved && saved.mac) || '',
            modelName: live.modelName || (saved && saved.modelName) || '',
            os: live.os || 'Tizen',
            powerState: live.powerState || 'on',
            reachable: true,
            developerMode: live.developerMode,
            developerIP: live.developerIP,
            duid: (saved && saved.duid) || '',
            platformVersion: (saved && saved.platformVersion) || '',
            signingProfile: (saved && saved.signingProfile) || '',
            lastDeployedAt: (saved && saved.lastDeployedAt) || '',
            lastDeployedVersion: (saved && saved.lastDeployedVersion) || '',
            saved: Boolean(saved)
        });
    }

    // Include saved TVs that are currently offline / in standby
    for (const saved of registry.tvs) {
        if (!saved.ip || seenIps.has(saved.ip)) continue;
        merged.push({
            alias: saved.alias || saved.ip,
            name: saved.alias || saved.ip,
            ip: saved.ip,
            port: saved.port || DEFAULT_SDB_PORT,
            mac: saved.mac || '',
            modelName: saved.modelName || '',
            os: 'Tizen',
            powerState: 'offline/standby',
            reachable: false,
            developerMode: false,
            developerIP: '',
            duid: saved.duid || '',
            platformVersion: saved.platformVersion || '',
            signingProfile: saved.signingProfile || '',
            lastDeployedAt: saved.lastDeployedAt || '',
            lastDeployedVersion: saved.lastDeployedVersion || '',
            saved: true
        });
    }

    // Sort reachable first, then by IP
    merged.sort((a, b) => {
        if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;
        return a.ip.localeCompare(b.ip, undefined, { numeric: true });
    });

    return merged;
}

function sendWakeOnLan(macAddress, tvIp) {
    return new Promise((resolve, reject) => {
        const cleanHex = String(macAddress || '').replace(/[^0-9a-fA-F]/g, '');
        if (cleanHex.length !== 12) {
            reject(new Error('No valid MAC address saved for this TV.'));
            return;
        }
        const macBytes = Buffer.from(cleanHex, 'hex');
        const packet = Buffer.alloc(6 + 16 * 6, 0xff);
        for (let i = 0; i < 16; i += 1) {
            macBytes.copy(packet, 6 + i * 6);
        }
        const udp = dgram.createSocket('udp4');
        let done = false;
        const finish = (err) => {
            if (done) return;
            done = true;
            try { udp.close(); } catch { /* ignore */ }
            if (err) reject(err);
            else resolve();
        };
        udp.on('error', finish);
        udp.bind(() => {
            udp.setBroadcast(true);
            const octets = String(tvIp || '').split('.');
            const bcast = octets.length === 4 ? `${octets[0]}.${octets[1]}.${octets[2]}.255` : '255.255.255.255';
            udp.send(packet, 0, packet.length, 9, bcast, finish);
        });
    });
}

/* ---------- Signing Profiles & SDB / Tizen Operations ---------- */

function parseSecurityProfilesOutput(output) {
    let active = '';
    const profiles = [];
    let current = null;
    const lines = String(output || '').split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();
        if (!trimmed) continue;

        const activeMatch = trimmed.match(/^Current Active Profile:\s*(.+)$/i);
        if (activeMatch) {
            active = activeMatch[1].trim();
            continue;
        }

        if (!/^\s/.test(line) && !trimmed.includes(':')) {
            current = { name: trimmed, author: '', distributor: '', distributor2: '' };
            profiles.push(current);
            continue;
        }

        if (current) {
            const authorMatch = trimmed.match(/^Author\s*:\s*(.*)$/i);
            const distMatch = trimmed.match(/^Distributor\s*:\s*(.*)$/i);
            const dist2Match = trimmed.match(/^Distributor2\s*:\s*(.*)$/i);
            if (authorMatch) current.author = authorMatch[1].trim();
            else if (distMatch) current.distributor = distMatch[1].trim();
            else if (dist2Match) current.distributor2 = dist2Match[1].trim();
        }
    }

    return { active, profiles };
}

async function listSigningProfiles(sdk) {
    if (!sdk.tzBin) return { active: '', profiles: [] };
    try {
        const { stdout } = await execFileAsync(sdk.tzBin, ['security-profiles', 'list'], 10000);
        return parseSecurityProfilesOutput(stdout);
    } catch {
        return { active: '', profiles: [] };
    }
}

async function connectSdbAndInspect(sdbBin, ip, port = DEFAULT_SDB_PORT) {
    const target = `${ip}:${port}`;
    const conn = await execFileAsync(sdbBin, ['connect', target], 8000);
    if (!/connected to|already connected/i.test(conn.combined)) {
        throw new Error(conn.combined || `SDB could not connect to ${target}`);
    }

    let duid = '';
    let platformVersion = '';
    let modelName = '';

    try {
        const cap = await execFileAsync(sdbBin, ['-s', target, 'capability'], 6000);
        const capText = cap.combined;
        const duidMatch = capText.match(/^duid:(.+)$/im);
        const verMatch = capText.match(/^platform_version:(.+)$/im);
        const modelMatch = capText.match(/^model_name:(.+)$/im);
        if (duidMatch) duid = duidMatch[1].trim();
        if (verMatch) platformVersion = verMatch[1].trim();
        if (modelMatch) modelName = modelMatch[1].trim();
    } catch {
        // Fallback below
    }

    if (!duid) {
        try {
            const out = await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'getduid'], 6000);
            const cleaned = out.stdout.replace(/^.*duid[:=\s]*/i, '').trim().split(/\s+/)[0];
            if (cleaned && cleaned.length >= 8 && !/error|not found|closed/i.test(cleaned)) {
                duid = cleaned;
            }
        } catch {
            // Optional fallback
        }
    }

    return { target, duid, platformVersion, modelName };
}

async function buildAndSignWgt(sdk, profileName) {
    if (!sdk.tzBin) {
        throw new Error(
            'Tizen CLI (`tz`) not found. Install the VS Code Tizen Extension or Tizen Studio, or set TZ_BIN.'
        );
    }
    try {
        fs.unlinkSync(WGT_PATH);
    } catch {
        // File might not exist yet
    }

    await execFileAsync(sdk.tzBin, ['build', PROJECT_DIR], 60000);
    const packArgs = profileName
        ? ['pack', '-s', profileName, PROJECT_DIR]
        : ['pack', PROJECT_DIR];
    await execFileAsync(sdk.tzBin, packArgs, 60000);

    if (!fs.existsSync(WGT_PATH)) {
        throw new Error(`Expected package missing at ${WGT_PATH}`);
    }

    const wgtMtime = fs.statSync(WGT_PATH).mtimeMs;
    for (const rel of ['js/main.js', 'js/apps.js', 'config.xml', 'index.html']) {
        const full = path.join(PROJECT_DIR, rel);
        if (fs.existsSync(full) && fs.statSync(full).mtimeMs > wgtMtime + 1000) {
            throw new Error(`Package ${WGT_PATH} is older than ${rel}; aborting deploy.`);
        }
    }
    return WGT_PATH;
}

function classifyInstallError(output) {
    const text = String(output || '');
    if (/error\s*-12|check certificate|invalid signature|certificate.*error|duid|distributor/i.test(text)) {
        return 'CERT_DUID';
    }
    if (/author certificate not match|signature.*different|already installed/i.test(text)) {
        return 'AUTHOR_MISMATCH';
    }
    if (/check privilege|privilege|partner|platform/i.test(text)) {
        return 'PRIVILEGE';
    }
    if (/closed|target offline|device not found|failed to connect/i.test(text)) {
        return 'CONNECTION';
    }
    return 'UNKNOWN';
}

async function installAndLaunchOnTv(sdbBin, tv, appMeta, shouldLaunch) {
    const target = `${tv.ip}:${tv.port || DEFAULT_SDB_PORT}`;

    // Best-effort kill running app before replacing
    try {
        await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'was_kill', appMeta.appId], 6000);
    } catch {
        // App may not be running
    }

    const pushRes = await execFileAsync(sdbBin, ['-s', target, 'push', WGT_PATH, REMOTE_WGT], 30000);
    if (/\berror\b|\bfailed\b/i.test(pushRes.combined)) {
        throw new Error(`Push failed: ${pushRes.combined}`);
    }

    const installRes = await execFileAsync(
        sdbBin,
        ['-s', target, 'shell', '0', 'vd_appinstall', appMeta.appId, REMOTE_WGT],
        45000
    );
    if (!/install completed/i.test(installRes.combined)) {
        const err = new Error(installRes.combined || 'TV install did not complete cleanly.');
        err.kind = classifyInstallError(installRes.combined);
        err.rawOutput = installRes.combined;
        throw err;
    }

    // Best-effort cleanup of temp .wgt
    try {
        await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'rmfile', REMOTE_WGT], 5000);
    } catch {
        // Not all sdbd builds expose rmfile
    }

    if (shouldLaunch) {
        const launchRes = await execFileAsync(
            sdbBin,
            ['-s', target, 'shell', '0', 'was_execute', appMeta.appId],
            12000
        );
        if (!/launched|resumed|successfully/i.test(launchRes.combined)) {
            throw new Error(`Installed, but launch failed: ${launchRes.combined}`);
        }
    }
}

/* ---------- Display & Guided Troubleshooting Helpers ---------- */

function formatTvStatusBadge(tv, localIps) {
    if (!tv.reachable) {
        return fmt(C.dim, 'Offline / Standby');
    }
    if (!tv.developerMode) {
        return fmt(C.yellow, 'Dev Mode OFF');
    }
    if (tv.developerIP && localIps.length > 0 && !localIps.includes(tv.developerIP)) {
        return fmt(C.yellow, `Dev IP mismatch (${tv.developerIP})`);
    }
    return fmt(C.green, 'Ready (Dev Mode ON)');
}

function printTvTable(tvs, localIps) {
    if (tvs.length === 0) {
        warn('No Samsung Tizen TVs were auto-discovered on your local network.');
        return;
    }
    console.log('');
    for (let i = 0; i < tvs.length; i += 1) {
        const tv = tvs[i];
        const num = fmt(C.bold + C.cyan, `[${i + 1}]`);
        const label = fmt(C.bold + C.white, tv.alias || tv.name || tv.ip);
        const model = tv.modelName ? fmt(C.dim, ` (${tv.modelName})`) : '';
        const status = formatTvStatusBadge(tv, localIps);
        const deployed = tv.lastDeployedVersion
            ? fmt(C.dim, `  last: v${tv.lastDeployedVersion}`)
            : '';
        const duidStr = tv.duid ? fmt(C.dim, `  DUID: ${tv.duid}`) : '';
        console.log(`  ${num} ${label}${model}`);
        console.log(`      IP: ${tv.ip}:${tv.port || DEFAULT_SDB_PORT}  ·  ${status}${deployed}${duidStr}`);
    }
    console.log('');
}

function printDeveloperModeGuide(tv, macIp) {
    console.log('');
    console.log(fmt(C.bold + C.yellow, `  Setup required on "${tv.alias || tv.ip}" (${tv.ip}):`));
    if (!tv.reachable) {
        info('This TV appears turned off or in standby. Turn it on first (or use Wake-on-LAN if MAC is saved).');
    } else if (!tv.developerMode) {
        info('Developer Mode is currently OFF on this TV.');
    } else if (tv.developerIP && macIp && tv.developerIP !== macIp) {
        info(`Developer Mode is ON, but Host PC IP on the TV is ${fmt(C.yellow, tv.developerIP)} instead of this Mac (${fmt(C.green, macIp)}).`);
    }
    console.log('');
    console.log(fmt(C.white, '  On the TV remote:'));
    console.log('    1. Open Samsung Smart Hub → Apps');
    console.log(`    2. Type ${fmt(C.bold + C.cyan, '12345')} on the remote (press the 123 button if using a Smart Remote)`);
    console.log(`    3. Turn ${fmt(C.bold, 'Developer Mode')} → ${fmt(C.green, 'ON')}`);
    console.log(`    4. Set ${fmt(C.bold, 'Host PC IP')} → ${fmt(C.bold + C.green, macIp || '<this Mac IP>')}`);
    console.log('    5. Click OK, then reboot the TV (hold Power ~4 seconds until Samsung logo appears)');
    console.log('');
}

function printDuidCertificateGuide(tv, profileName, errKind) {
    console.log('');
    if (errKind === 'AUTHOR_MISMATCH') {
        console.log(fmt(C.bold + C.yellow, `  Existing install on "${tv.alias || tv.ip}" was signed with a different author certificate.`));
        info('Uninstall Quiet Cinema from the TV (Apps → Quiet Cinema → Hold Select → Delete) and retry.');
        console.log('');
        return;
    }
    console.log(fmt(C.bold + C.yellow, `  Certificate / DUID registration needed for "${tv.alias || tv.ip}"`));
    console.log('');
    if (tv.duid) {
        console.log(`  TV DUID:  ${fmt(C.bold + C.green, tv.duid)}`);
    } else {
        warn('Could not read TV DUID automatically. Ensure Developer Mode & SDB are connected.');
    }
    console.log(`  Profile:  ${fmt(C.bold + C.cyan, profileName || 'cleanframe')}`);
    console.log('');
    console.log(fmt(C.white, '  One Samsung Distributor Certificate supports up to 50 TVs in your home.'));
    console.log(fmt(C.white, '  Add this TV\'s DUID to your profile once, and future updates deploy automatically:'));
    console.log('    1. Open VS Code (Tizen Extension) → Command Palette → "Tizen: Certificate Manager"');
    console.log(`    2. Select Samsung Certificate profile "${profileName || 'cleanframe'}" (or create one for TV)`);
    console.log('    3. Under Distributor Certificate → Add this TV\'s DUID (keep existing TV DUIDs in the list!)');
    console.log('    4. Sign in with your Samsung Account to regenerate distributor.p12');
    console.log('    5. Return here and choose [r] Re-sign & Retry');
    console.log('');
}

/* ---------- Interactive Prompt Helpers ---------- */

function parseSelectionInput(input, max) {
    const clean = String(input || '').trim().toLowerCase();
    if (!clean) return [];
    if (clean === 'a' || clean === 'all') {
        return Array.from({ length: max }, (_, i) => i);
    }
    const indices = new Set();
    for (const part of clean.split(/[,\s]+/)) {
        if (!part) continue;
        const range = part.match(/^(\d+)-(\d+)$/);
        if (range) {
            const start = Number(range[1]);
            const end = Number(range[2]);
            for (let n = Math.min(start, end); n <= Math.max(start, end); n += 1) {
                if (n >= 1 && n <= max) indices.add(n - 1);
            }
        } else if (/^\d+$/.test(part)) {
            const n = Number(part);
            if (n >= 1 && n <= max) indices.add(n - 1);
        }
    }
    return Array.from(indices);
}

function parseTvArg(raw) {
    const trimmed = String(raw || '').trim();
    if (trimmed.includes(':')) {
        const [ip, portStr] = trimmed.split(':');
        return { ip: ip.trim(), port: Number(portStr) || DEFAULT_SDB_PORT };
    }
    return { ip: trimmed, port: DEFAULT_SDB_PORT };
}

function isIpv4(str) {
    return /^(\d{1,3}\.){3}\d{1,3}$/.test(String(str || '').trim());
}

/* ---------- CLI Argument Parsing ---------- */

function parseCliArgs(argv) {
    const opts = {
        help: false,
        scan: false,
        all: false,
        noLaunch: false,
        profile: process.env.SIGN_PROFILE || '',
        duidTarget: '',
        tvTargets: []
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '-h' || arg === '--help') opts.help = true;
        else if (arg === '--scan') opts.scan = true;
        else if (arg === '--all') opts.all = true;
        else if (arg === '--no-launch') opts.noLaunch = true;
        else if (arg === '--profile' && argv[i + 1]) opts.profile = argv[++i];
        else if (arg === '--duid' && argv[i + 1]) opts.duidTarget = argv[++i];
        else if (arg === '--tv' && argv[i + 1]) opts.tvTargets.push(argv[++i]);
        else if (!arg.startsWith('-')) opts.tvTargets.push(arg);
    }

    return opts;
}

function printHelp() {
    console.log(`
Quiet Cinema — Home TV Installer & Multi-TV Deployer

Usage:
  node home-deploy.js                     Launch interactive home installer wizard
  node home-deploy.js --scan              Scan home Wi-Fi & show all Samsung TVs + Dev Mode status
  node home-deploy.js --all               Build once & deploy to all saved TVs in home-tvs.json
  node home-deploy.js --tv <ip-or-name>   Deploy to a specific TV (repeatable: --tv Living --tv 10.0.0.15)
  node home-deploy.js --duid <ip>         Connect via SDB, display & copy a TV's DUID to clipboard
  node home-deploy.js --profile <name>    Override Tizen signing profile (default: active profile)
  node home-deploy.js --no-launch         Install without automatically launching on TV
  node home-deploy.js --help              Show this help
`);
}

/* ---------- Main Flows ---------- */

async function ensureTvReadyInteractive(rl, tv, sdk, primaryMacIp, localIps) {
    while (true) {
        const fresh = await fetchSamsungTvRestInfo(tv.ip, 1500);
        if (fresh) {
            tv.reachable = true;
            tv.name = fresh.name;
            if (!tv.alias || tv.alias === tv.ip) tv.alias = fresh.name;
            tv.modelName = fresh.modelName || tv.modelName;
            tv.mac = fresh.mac || tv.mac;
            tv.developerMode = fresh.developerMode;
            tv.developerIP = fresh.developerIP;
            tv.powerState = fresh.powerState;
        } else {
            tv.reachable = false;
        }

        const ipMismatch = Boolean(tv.developerIP && localIps.length > 0 && !localIps.includes(tv.developerIP));
        if (tv.reachable && tv.developerMode && !ipMismatch) {
            try {
                const sdbInfo = await connectSdbAndInspect(sdk.sdbBin, tv.ip, tv.port);
                if (sdbInfo.duid) tv.duid = sdbInfo.duid;
                if (sdbInfo.platformVersion) tv.platformVersion = sdbInfo.platformVersion;
                if (sdbInfo.modelName && !tv.modelName) tv.modelName = sdbInfo.modelName;
                ok(`Connected to ${fmt(C.bold, tv.alias)} (${tv.ip}) — Tizen ${tv.platformVersion || '?'}, DUID: ${fmt(C.cyan, tv.duid || 'unknown')}`);
                return { ready: true };
            } catch (err) {
                warn(`TV responded on HTTP, but SDB connect failed: ${err.message}`);
                info('If you just enabled Developer Mode or changed Host PC IP, reboot the TV (hold Power ~4s).');
            }
        } else {
            printDeveloperModeGuide(tv, primaryMacIp);
        }

        if (!rl) {
            return { ready: false, reason: !tv.reachable ? 'Offline' : !tv.developerMode ? 'Dev Mode OFF' : 'Dev IP mismatch / SDB unreachable' };
        }

        const wakeHint = tv.mac ? ' / [w] Wake TV' : '';
        const ans = (await rl.question(`  Action for ${tv.alias} ([r] Re-check${wakeHint} / [t] Try SDB anyway / [s] Skip): `)).trim().toLowerCase();

        if (ans === 'w' && tv.mac) {
            try {
                await sendWakeOnLan(tv.mac, tv.ip);
                ok(`Sent Wake-on-LAN packet to ${tv.mac}. Waiting 4 seconds...`);
                await new Promise((r) => setTimeout(r, 4000));
            } catch (err) {
                fail(`Wake-on-LAN failed: ${err.message}`);
            }
        } else if (ans === 't') {
            try {
                const sdbInfo = await connectSdbAndInspect(sdk.sdbBin, tv.ip, tv.port);
                if (sdbInfo.duid) tv.duid = sdbInfo.duid;
                if (sdbInfo.platformVersion) tv.platformVersion = sdbInfo.platformVersion;
                ok(`Connected via SDB! DUID: ${fmt(C.cyan, tv.duid || 'unknown')}`);
                return { ready: true };
            } catch (err) {
                fail(`SDB connection failed: ${err.message}`);
            }
        } else if (ans === 's' || ans === 'q') {
            return { ready: false, reason: 'Skipped' };
        }
    }
}

async function deployToSelectedTvs(selectedTvs, opts, rl, sdk, appMeta, reg, localIfaces) {
    const localIps = localIfaces.map((x) => x.ip);
    const primaryMacIp = localIps[0] || '';
    const profileInfo = await listSigningProfiles(sdk);
    let defaultProfile = opts.profile || reg.defaultProfile || profileInfo.active || 'cleanframe';

    if (rl && profileInfo.profiles.length > 0 && !opts.profile) {
        section('Signing Profile');
        for (let i = 0; i < profileInfo.profiles.length; i += 1) {
            const p = profileInfo.profiles[i];
            const tag = p.name === defaultProfile ? fmt(C.green, ' (default)') : '';
            info(`[${i + 1}] ${fmt(C.bold, p.name)}${tag}`);
        }
        if (profileInfo.profiles.length > 1) {
            const pick = (await rl.question(`  Choose signing profile [Enter for ${defaultProfile}]: `)).trim();
            if (/^\d+$/.test(pick)) {
                const idx = Number(pick) - 1;
                if (profileInfo.profiles[idx]) {
                    defaultProfile = profileInfo.profiles[idx].name;
                }
            } else if (pick) {
                defaultProfile = pick;
            }
        } else {
            ok(`Using signing profile: ${fmt(C.bold, defaultProfile)}`);
        }
    }

    reg.defaultProfile = defaultProfile;

    // Step 1: Preflight check & SDB connection for every selected TV
    section('Checking TV Readiness & SDB Connection');
    const readyTvs = [];
    const results = [];

    for (const tv of selectedTvs) {
        const check = await ensureTvReadyInteractive(rl, tv, sdk, primaryMacIp, localIps);
        if (check.ready) {
            if (!tv.signingProfile) tv.signingProfile = defaultProfile;
            if (opts.profile) tv.signingProfile = opts.profile;

            // Optional friendly room name prompt for newly discovered TVs
            if (rl && !tv.saved) {
                const aliasInput = (await rl.question(`  Name for this TV [Enter for "${tv.alias}"]: `)).trim();
                if (aliasInput) tv.alias = aliasInput;
            }
            upsertRegistryTv(reg, tv);
            saveRegistry(reg);
            readyTvs.push(tv);
        } else {
            results.push({ tv, status: 'SKIPPED', detail: check.reason });
        }
    }

    if (readyTvs.length === 0) {
        warn('No TVs were ready for deployment.');
        return results;
    }

    // Check if any ready TV has an unverified DUID for its profile and offer quick copy
    if (rl) {
        const unverified = readyTvs.filter((tv) => tv.duid && !isDuidVerifiedForProfile(reg, tv.signingProfile, tv.duid));
        if (unverified.length > 0) {
            section('New TV Certificate Check');
            for (const tv of unverified) {
                info(`${fmt(C.bold, tv.alias)} (${tv.ip}) — DUID: ${fmt(C.bold + C.cyan, tv.duid)}`);
            }
            info(`Make sure ${unverified.length === 1 ? 'this DUID is' : 'these DUIDs are'} included in your "${defaultProfile}" Samsung Distributor Certificate.`);
            const ans = (await rl.question('  Proceed to build & install now? ([Enter] Yes / [c] Copy DUID(s) to clipboard first): ')).trim().toLowerCase();
            if (ans === 'c') {
                const payload = unverified.map((t) => t.duid).join('\n');
                if (copyToClipboard(payload)) {
                    ok('Copied DUID(s) to clipboard! Add them in Tizen Certificate Manager, then press Enter to continue.');
                    await rl.question('  Press Enter once your certificate is updated... ');
                } else {
                    warn('Clipboard copy unavailable; copy the DUID(s) printed above.');
                }
            }
        }
    }

    // Group TVs by signing profile so we build & sign ONCE per profile
    const byProfile = new Map();
    for (const tv of readyTvs) {
        const prof = tv.signingProfile || defaultProfile;
        if (!byProfile.has(prof)) byProfile.set(prof, []);
        byProfile.get(prof).push(tv);
    }

    for (const [profileName, groupTvs] of byProfile.entries()) {
        section(`Building & Signing ${appMeta.name} (profile: ${profileName})`);
        try {
            await buildAndSignWgt(sdk, profileName);
            ok(`Built & signed ${path.relative(ROOT_DIR, WGT_PATH)}`);
        } catch (err) {
            fail(`Build/sign failed: ${err.message}`);
            for (const tv of groupTvs) {
                results.push({ tv, status: 'FAILED', detail: 'Build/sign error' });
            }
            continue;
        }

        for (const tv of groupTvs) {
            section(`Deploying to ${tv.alias} (${tv.ip})`);
            let deployed = false;

            while (!deployed) {
                try {
                    await installAndLaunchOnTv(sdk.sdbBin, tv, appMeta, !opts.noLaunch);
                    deployed = true;
                    tv.lastDeployedAt = new Date().toISOString();
                    tv.lastDeployedVersion = appMeta.version;
                    if (tv.duid) markDuidVerifiedForProfile(reg, profileName, tv.duid);
                    upsertRegistryTv(reg, tv);
                    saveRegistry(reg);
                    ok(`${appMeta.name} v${appMeta.version} is ${opts.noLaunch ? 'installed' : 'live'} on ${fmt(C.bold, tv.alias)}!`);
                    results.push({ tv, status: 'DEPLOYED', detail: opts.noLaunch ? 'Installed' : 'Installed & Launched' });
                } catch (err) {
                    fail(`Deploy failed on ${tv.alias}: ${err.message}`);

                    if (err.kind === 'CERT_DUID' || err.kind === 'AUTHOR_MISMATCH') {
                        printDuidCertificateGuide(tv, profileName, err.kind);
                    }

                    if (!rl) {
                        results.push({ tv, status: 'FAILED', detail: err.kind || err.message });
                        break;
                    }

                    const copyHint = tv.duid && process.platform === 'darwin' ? ' / [c] Copy DUID' : '';
                    const next = (await rl.question(`  Retry ${tv.alias}? ([r] Re-sign & Retry${copyHint} / [s] Skip): `)).trim().toLowerCase();

                    if (next === 'c' && tv.duid) {
                        if (copyToClipboard(tv.duid)) {
                            ok(`Copied ${tv.duid} to clipboard.`);
                        }
                        await rl.question('  Update your Samsung Distributor Certificate, then press Enter to re-sign & retry... ');
                        try {
                            await buildAndSignWgt(sdk, profileName);
                            ok('Re-signed package.');
                        } catch (buildErr) {
                            fail(`Re-sign failed: ${buildErr.message}`);
                        }
                    } else if (next === 'r') {
                        try {
                            await buildAndSignWgt(sdk, profileName);
                            ok('Re-signed package.');
                        } catch (buildErr) {
                            fail(`Re-sign failed: ${buildErr.message}`);
                        }
                    } else {
                        results.push({ tv, status: 'FAILED', detail: err.kind || 'Skipped after error' });
                        break;
                    }
                }
            }
        }
    }

    // Final Summary
    section('Deployment Summary');
    for (const r of results) {
        const badge = r.status === 'DEPLOYED'
            ? fmt(C.green, '✔ LIVE   ')
            : r.status === 'SKIPPED'
                ? fmt(C.yellow, '• SKIPPED')
                : fmt(C.red, '✖ FAILED ');
        console.log(`  ${badge}  ${fmt(C.bold, r.tv.alias)} (${r.tv.ip}) — ${r.detail}`);
    }
    console.log('');
    return results;
}

async function runDuidMode(targetRaw, sdk) {
    const { ip, port } = parseTvArg(targetRaw);
    section(`Reading DUID from ${ip}:${port}`);
    const rest = await fetchSamsungTvRestInfo(ip, 1500);
    if (rest) {
        info(`TV: ${rest.name} (${rest.modelName || 'Samsung TV'}) · Developer Mode: ${rest.developerMode ? 'ON' : 'OFF'}${rest.developerIP ? ` (Host IP: ${rest.developerIP})` : ''}`);
    }
    const sdbInfo = await connectSdbAndInspect(sdk.sdbBin, ip, port);
    if (!sdbInfo.duid) {
        fail('Connected via SDB, but TV did not report a DUID.');
        process.exitCode = 1;
        return;
    }
    ok(`TV DUID: ${fmt(C.bold + C.green, sdbInfo.duid)}`);
    if (sdbInfo.platformVersion) info(`Tizen Version: ${sdbInfo.platformVersion}`);
    if (copyToClipboard(sdbInfo.duid)) {
        ok('Copied DUID to macOS clipboard.');
    }
}

async function main() {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
        printHelp();
        return;
    }

    const appMeta = readAppMetadata();
    printBanner(appMeta);

    const sdk = resolveSdkTools();

    if (opts.duidTarget) {
        if (!sdk.sdbBin) {
            fail('Could not find Tizen `sdb` binary.');
            info('Expected at ~/.tizen-extension-platform/server/sdktools/data/tools/sdb or ~/tizen-studio/tools/sdb');
            process.exitCode = 1;
            return;
        }
        await runDuidMode(opts.duidTarget, sdk);
        return;
    }

    const reg = loadRegistry();
    const localIfaces = getLocalLanInterfaces();
    const localIps = localIfaces.map((x) => x.ip);
    const primaryMacIp = localIps[0] || '';

    if (primaryMacIp) {
        info(`This Mac's LAN IP: ${fmt(C.bold + C.green, primaryMacIp)}` +
            (localIps.length > 1 ? fmt(C.dim, ` (also: ${localIps.slice(1).join(', ')})`) : ''));
    } else {
        warn('Could not detect a local IPv4 address. Ensure this Mac is connected to your home Wi-Fi/LAN.');
    }

    // Non-interactive --scan mode (does not require SDB)
    if (opts.scan) {
        section('Scanning Home Network for Samsung Tizen TVs');
        const tvs = await discoverHomeTvs(reg, localIfaces);
        printTvTable(tvs, localIps);
        return;
    }

    if (!sdk.sdbBin || !sdk.tzBin) {
        if (!sdk.sdbBin) {
            fail('Could not find Tizen `sdb` binary.');
            info('Expected at ~/.tizen-extension-platform/server/sdktools/data/tools/sdb or ~/tizen-studio/tools/sdb');
        }
        if (!sdk.tzBin) {
            fail('Could not find Tizen `tz` CLI binary.');
            info('Expected at ~/.tizen-extension-platform/server/sdktools/data/tools/tizen-core/tz or ~/tizen-studio/tools/tizen-core/tz');
        }
        process.exitCode = 1;
        return;
    }

    // Non-interactive --all or --tv mode
    if (opts.all || opts.tvTargets.length > 0) {
        const selected = [];
        if (opts.all) {
            if (reg.tvs.length === 0) {
                warn('No TVs saved in home-tvs.json yet. Run `node home-deploy.js` interactively first.');
                process.exitCode = 1;
                return;
            }
            for (const saved of reg.tvs) selected.push({ ...saved, saved: true });
        } else {
            for (const raw of opts.tvTargets) {
                const match = reg.tvs.find((t) =>
                    t.ip === raw ||
                    t.alias.toLowerCase() === raw.toLowerCase() ||
                    t.alias.toLowerCase().includes(raw.toLowerCase())
                );
                if (match) {
                    selected.push({ ...match, saved: true });
                } else {
                    const parsed = parseTvArg(raw);
                    if (!isIpv4(parsed.ip)) {
                        fail(`"${raw}" did not match any saved TV in home-tvs.json and is not a valid IPv4 address.`);
                        process.exitCode = 1;
                        return;
                    }
                    selected.push({ alias: parsed.ip, ip: parsed.ip, port: parsed.port, saved: false });
                }
            }
        }
        const results = await deployToSelectedTvs(selected, opts, null, sdk, appMeta, reg, localIfaces);
        if (results.some((r) => r.status !== 'DEPLOYED')) {
            process.exitCode = 1;
        }
        return;
    }

    // Interactive Home Installer Wizard
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
        section('Discovering Samsung Tizen TVs on Home Network');
        info('Scanning local Wi-Fi/LAN (takes ~1-2 seconds)...');
        let tvs = await discoverHomeTvs(reg, localIfaces);

        while (true) {
            printTvTable(tvs, localIps);

            console.log(fmt(C.dim, '  Options:'));
            if (tvs.length > 0) {
                console.log('    • Enter TV number(s) to deploy (e.g. 1 or 1,2 or all)');
            }
            console.log('    • [m] Enter a TV IP manually');
            console.log('    • [r] Re-scan home network');
            console.log('    • [q] Quit');
            console.log('');

            const choice = (await rl.question('  Your choice: ')).trim();
            const lower = choice.toLowerCase();

            if (lower === 'q' || lower === 'quit' || lower === 'exit') {
                return;
            }

            if (lower === 'r' || lower === 'rescan') {
                section('Re-scanning Home Network');
                tvs = await discoverHomeTvs(reg, localIfaces);
                continue;
            }

            let selectedTvs = [];
            if (lower === 'm' || isIpv4(parseTvArg(choice).ip)) {
                const rawIp = lower === 'm'
                    ? (await rl.question('  Enter TV IP address (e.g. 10.0.0.15): ')).trim()
                    : choice;
                const parsed = parseTvArg(rawIp);
                if (!isIpv4(parsed.ip)) {
                    warn(`"${rawIp}" does not look like an IPv4 address.`);
                    continue;
                }
                const existing = tvs.find((t) => t.ip === parsed.ip);
                if (existing) {
                    selectedTvs = [existing];
                } else {
                    const live = await fetchSamsungTvRestInfo(parsed.ip, 1500);
                    selectedTvs = [{
                        alias: (live && live.name) || parsed.ip,
                        name: (live && live.name) || parsed.ip,
                        ip: parsed.ip,
                        port: parsed.port,
                        mac: (live && live.mac) || '',
                        modelName: (live && live.modelName) || '',
                        reachable: Boolean(live),
                        developerMode: Boolean(live && live.developerMode),
                        developerIP: (live && live.developerIP) || '',
                        saved: false
                    }];
                }
            } else {
                const indices = parseSelectionInput(choice, tvs.length);
                if (indices.length === 0) {
                    warn('Please pick a TV number, "all", "m" to enter an IP, or "r" to rescan.');
                    continue;
                }
                selectedTvs = indices.map((idx) => tvs[idx]);
            }

            await deployToSelectedTvs(selectedTvs, opts, rl, sdk, appMeta, reg, localIfaces);

            const again = (await rl.question('  Deploy to another TV? ([y] Yes / [Enter] Finish): ')).trim().toLowerCase();
            if (again !== 'y' && again !== 'yes') {
                break;
            }
            tvs = await discoverHomeTvs(reg, localIfaces);
        }
    } finally {
        rl.close();
    }
}

main().catch((err) => {
    fail(err && err.message ? err.message : String(err));
    process.exitCode = 1;
});

#!/usr/bin/env node
'use strict';

/**
 * Quiet Cinema — Local Web GUI Server for Installing & Managing Home Samsung TVs
 *
 * Zero-dependency Node.js server that shares home-tvs.json with home-deploy.js.
 * Provides device discovery, live TV readiness inspection, DUID extraction,
 * signing profile management, Wake-on-LAN, app launch/stop/uninstall, and
 * real-time SSE-streamed multi-TV build & deploy.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const dgram = require('dgram');
const { execFile, spawn } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECT_DIR = path.join(ROOT_DIR, 'MyProject');
const CONFIG_XML_PATH = path.join(PROJECT_DIR, 'config.xml');
const WGT_PATH = path.join(PROJECT_DIR, 'Debug', 'MyProject.wgt');
const REGISTRY_PATH = path.join(ROOT_DIR, 'home-tvs.json');
const INDEX_HTML_PATH = path.join(__dirname, 'index.html');
const REMOTE_WGT = '/home/owner/share/tmp/sdk_tools/MyProject.wgt';
const DEFAULT_SDB_PORT = 26101;
const TV_HTTP_PORT = 8001;

const PORT = Number(process.env.PORT) || 3456;
const HOST = process.env.HOST || '127.0.0.1';
const AUTO_OPEN = process.argv.includes('--open');

/* ---------- App Metadata & SDK Tools ---------- */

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

function findPath(candidates, requireExec = true) {
    for (const candidate of candidates) {
        if (!candidate) continue;
        try {
            fs.accessSync(candidate, requireExec ? fs.constants.X_OK : fs.constants.F_OK);
            return candidate;
        } catch {
            // Try next
        }
    }
    return null;
}

function resolveSdkTools() {
    const home = os.homedir();
    const tzBin = findPath([
        process.env.TZ_BIN,
        path.join(home, '.tizen-extension-platform/server/sdktools/data/tools/tizen-core/tz'),
        path.join(home, 'tizen-studio/tools/tizen-core/tz')
    ]);
    const sdbBin = findPath([
        process.env.SDB_BIN,
        path.join(home, '.tizen-extension-platform/server/sdktools/data/tools/sdb'),
        path.join(home, 'tizen-studio/tools/sdb')
    ]);
    const certManagerApp = findPath([
        path.join(home, '.tizen-extension-platform/server/sdktools/data/tools/certificate-manager/certificate-manager.app'),
        path.join(home, 'tizen-studio/tools/certificate-manager/certificate-manager.app')
    ], false);
    return { tzBin, sdbBin, certManagerApp };
}

function execFileAsync(bin, args, timeoutMs = 20000) {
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

/* ---------- Shared Registry (home-tvs.json) ---------- */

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
    return clean;
}

function upsertRegistryTv(reg, entry) {
    const idx = reg.tvs.findIndex((t) =>
        t.ip === entry.ip ||
        (entry.duid && t.duid && t.duid === entry.duid) ||
        (entry.mac && t.mac && t.mac.toLowerCase() === entry.mac.toLowerCase())
    );
    const cleaned = Object.fromEntries(
        Object.entries(entry).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    if (idx >= 0) {
        reg.tvs[idx] = { ...reg.tvs[idx], ...cleaned };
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

function markDuidVerified(reg, profile, duid) {
    if (!profile || !duid) return;
    if (!Array.isArray(reg.verifiedDuidsByProfile[profile])) {
        reg.verifiedDuidsByProfile[profile] = [];
    }
    if (!reg.verifiedDuidsByProfile[profile].includes(duid)) {
        reg.verifiedDuidsByProfile[profile].push(duid);
    }
}

/* ---------- Network Discovery & TV Inspection ---------- */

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

function isIpv4(str) {
    return /^(\d{1,3}\.){3}\d{1,3}$/.test(String(str || '').trim());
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
                            modelName: dev.modelName || '',
                            os: dev.OS || 'Tizen',
                            powerState: dev.PowerState || 'on',
                            mac: dev.wifiMac || dev.mac || '',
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
                    // Ignore multicast error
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

// In-memory live telemetry cache keyed by IP
const liveCache = new Map();

async function scanNetworkAndMerge() {
    const reg = loadRegistry();
    const localIfaces = getLocalLanInterfaces();
    const candidateIps = new Set();

    for (const saved of reg.tvs) {
        if (saved.ip) candidateIps.add(saved.ip);
    }

    const ssdpPromise = discoverSsdpIps(1200);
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

    const openFlags = await mapWithConcurrency(subnetIps, 64, (ip) => probePortOpen(ip, TV_HTTP_PORT, 320));
    for (let i = 0; i < subnetIps.length; i += 1) {
        if (openFlags[i]) candidateIps.add(subnetIps[i]);
    }

    const ssdpIps = await ssdpPromise;
    for (const ip of ssdpIps) candidateIps.add(ip);

    const ipList = Array.from(candidateIps);
    const liveInfos = await mapWithConcurrency(ipList, 16, (ip) => fetchSamsungTvRestInfo(ip, 1500));

    liveCache.clear();
    for (let i = 0; i < ipList.length; i += 1) {
        if (liveInfos[i]) {
            liveCache.set(ipList[i], liveInfos[i]);
        }
    }

    return buildMergedDeviceList(reg, localIfaces);
}

function buildMergedDeviceList(reg, localIfaces) {
    const localIps = localIfaces.map((x) => x.ip);
    const merged = [];
    const seenIps = new Set();

    // First include all saved TVs with any cached live info
    for (const saved of reg.tvs) {
        seenIps.add(saved.ip);
        const live = liveCache.get(saved.ip);
        merged.push(formatDeviceRecord(saved, live, localIps, true));
    }

    // Then include newly discovered unsaved TVs
    for (const [ip, live] of liveCache.entries()) {
        if (seenIps.has(ip)) continue;
        merged.push(formatDeviceRecord({
            alias: live.name,
            ip,
            port: DEFAULT_SDB_PORT,
            mac: live.mac,
            modelName: live.modelName,
            duid: '',
            platformVersion: '',
            signingProfile: reg.defaultProfile || '',
            lastDeployedAt: '',
            lastDeployedVersion: ''
        }, live, localIps, false));
    }

    merged.sort((a, b) => {
        if (a.saved !== b.saved) return a.saved ? -1 : 1;
        if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;
        return a.ip.localeCompare(b.ip, undefined, { numeric: true });
    });

    return merged;
}

function formatDeviceRecord(saved, live, localIps, isSaved) {
    const reachable = Boolean(live && live.reachable);
    const developerMode = Boolean(live && live.developerMode);
    const developerIP = (live && live.developerIP) || '';
    const ipMismatch = reachable && developerMode && developerIP && localIps.length > 0 && !localIps.includes(developerIP);

    let readiness = 'unknown';
    if (!live) readiness = 'unchecked';
    else if (!reachable) readiness = 'offline';
    else if (!developerMode) readiness = 'dev_off';
    else if (ipMismatch) readiness = 'ip_mismatch';
    else readiness = 'ready';

    return {
        saved: isSaved,
        alias: saved.alias || (live && live.name) || saved.ip,
        detectedName: (live && live.name) || '',
        ip: saved.ip,
        port: Number(saved.port) || DEFAULT_SDB_PORT,
        mac: (live && live.mac) || saved.mac || '',
        modelName: (live && live.modelName) || saved.modelName || '',
        duid: saved.duid || '',
        platformVersion: saved.platformVersion || '',
        signingProfile: saved.signingProfile || '',
        lastDeployedAt: saved.lastDeployedAt || '',
        lastDeployedVersion: saved.lastDeployedVersion || '',
        reachable,
        powerState: (live && live.powerState) || (live ? 'offline' : 'unknown'),
        developerMode,
        developerIP,
        ipMismatch,
        readiness
    };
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

/* ---------- Signing Profiles & SDB / Tizen Commands ---------- */

function parseSecurityProfilesOutput(output) {
    let active = '';
    const profiles = [];
    let current = null;
    for (const rawLine of String(output || '').split(/\r?\n/)) {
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
        const duidMatch = cap.combined.match(/^duid:(.+)$/im);
        const verMatch = cap.combined.match(/^platform_version:(.+)$/im);
        const modelMatch = cap.combined.match(/^model_name:(.+)$/im);
        if (duidMatch) duid = duidMatch[1].trim();
        if (verMatch) platformVersion = verMatch[1].trim();
        if (modelMatch) modelName = modelMatch[1].trim();
    } catch {
        // Fallback
    }

    if (!duid) {
        try {
            const out = await execFileAsync(sdbBin, ['-s', target, 'shell', '0', 'getduid'], 6000);
            const cleaned = out.stdout.replace(/^.*duid[:=\s]*/i, '').trim().split(/\s+/)[0];
            if (cleaned && cleaned.length >= 8 && !/error|not found|closed/i.test(cleaned)) {
                duid = cleaned;
            }
        } catch {
            // Optional
        }
    }

    return { target, duid, platformVersion, modelName };
}

async function buildAndSignWgt(sdk, profileName) {
    if (!sdk.tzBin) {
        throw new Error('Tizen CLI (`tz`) not found.');
    }
    try {
        fs.unlinkSync(WGT_PATH);
    } catch {
        // Might not exist
    }
    await execFileAsync(sdk.tzBin, ['build', PROJECT_DIR], 60000);
    const packArgs = profileName ? ['pack', '-s', profileName, PROJECT_DIR] : ['pack', PROJECT_DIR];
    await execFileAsync(sdk.tzBin, packArgs, 60000);

    if (!fs.existsSync(WGT_PATH)) {
        throw new Error(`Expected package missing at ${WGT_PATH}`);
    }
    return WGT_PATH;
}

function classifyInstallError(output) {
    const text = String(output || '');
    if (/error\s*-12|check certificate|invalid signature|certificate.*error|duid|distributor/i.test(text)) {
        return 'CERT_DUID';
    }
    if (/author certificate not match|signature.*different/i.test(text)) {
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

/* ---------- SSE Event Bus & Deploy Job Runner ---------- */

const sseClients = new Set();
let activeJob = null;

function broadcastEvent(type, payload) {
    const data = JSON.stringify({ type, ts: Date.now(), ...payload });
    for (const res of sseClients) {
        try {
            res.write(`event: ${type}\ndata: ${data}\n\n`);
        } catch {
            sseClients.delete(res);
        }
    }
}

function emitLog(level, message, extra = {}) {
    broadcastEvent('log', { level, message, ...extra });
}

async function runDeployJob(ips, shouldLaunch) {
    const sdk = resolveSdkTools();
    const appMeta = readAppMetadata();
    const reg = loadRegistry();
    const profilesInfo = await listSigningProfiles(sdk);
    const fallbackProfile = reg.defaultProfile || profilesInfo.active || 'cleanframe';

    if (!sdk.tzBin || !sdk.sdbBin) {
        throw new Error('Tizen SDK tools (`tz` and `sdb`) are required for deployment.');
    }

    activeJob = {
        running: true,
        startedAt: Date.now(),
        ips: [...ips],
        results: []
    };
    broadcastEvent('job_start', { ips, version: appMeta.version });

    try {
        // Resolve TV entries and inspect each via SDB
        const targets = [];
        for (const ip of ips) {
            const saved = reg.tvs.find((t) => t.ip === ip);
            const live = await fetchSamsungTvRestInfo(ip, 1500);
            if (live) liveCache.set(ip, live);
            const tv = {
                alias: (saved && saved.alias) || (live && live.name) || ip,
                ip,
                port: (saved && saved.port) || DEFAULT_SDB_PORT,
                mac: (live && live.mac) || (saved && saved.mac) || '',
                modelName: (live && live.modelName) || (saved && saved.modelName) || '',
                duid: (saved && saved.duid) || '',
                platformVersion: (saved && saved.platformVersion) || '',
                signingProfile: (saved && saved.signingProfile) || fallbackProfile
            };
            targets.push(tv);
        }

        // Group by signing profile so we build & sign once per profile
        const byProfile = new Map();
        for (const tv of targets) {
            const prof = tv.signingProfile || fallbackProfile;
            if (!byProfile.has(prof)) byProfile.set(prof, []);
            byProfile.get(prof).push(tv);
        }

        for (const [profileName, groupTvs] of byProfile.entries()) {
            emitLog('step', `Building & signing ${appMeta.name} v${appMeta.version} (profile: ${profileName})...`);
            try {
                await buildAndSignWgt(sdk, profileName);
                emitLog('ok', `Package built & signed with "${profileName}".`);
            } catch (err) {
                emitLog('err', `Build/sign failed for "${profileName}": ${err.message}`);
                for (const tv of groupTvs) {
                    const res = { ip: tv.ip, alias: tv.alias, status: 'failed', error: err.message, kind: 'BUILD' };
                    activeJob.results.push(res);
                    broadcastEvent('tv_result', res);
                }
                continue;
            }

            for (const tv of groupTvs) {
                const target = `${tv.ip}:${tv.port}`;
                emitLog('step', `Connecting SDB to ${tv.alias} (${target})...`, { ip: tv.ip });

                try {
                    const sdbInfo = await connectSdbAndInspect(sdk.sdbBin, tv.ip, tv.port);
                    if (sdbInfo.duid) tv.duid = sdbInfo.duid;
                    if (sdbInfo.platformVersion) tv.platformVersion = sdbInfo.platformVersion;
                    if (sdbInfo.modelName && !tv.modelName) tv.modelName = sdbInfo.modelName;

                    emitLog('info', `Connected — Tizen ${tv.platformVersion || '?'}, DUID: ${tv.duid || 'unknown'}`, { ip: tv.ip });

                    try {
                        await execFileAsync(sdk.sdbBin, ['-s', target, 'shell', '0', 'was_kill', appMeta.appId], 6000);
                    } catch {
                        // Not running
                    }

                    emitLog('info', `Pushing MyProject.wgt to ${tv.alias}...`, { ip: tv.ip });
                    const pushRes = await execFileAsync(sdk.sdbBin, ['-s', target, 'push', WGT_PATH, REMOTE_WGT], 30000);
                    if (/\berror\b|\bfailed\b/i.test(pushRes.combined)) {
                        throw new Error(`Push failed: ${pushRes.combined}`);
                    }

                    emitLog('info', `Installing on ${tv.alias}...`, { ip: tv.ip });
                    const installRes = await execFileAsync(
                        sdk.sdbBin,
                        ['-s', target, 'shell', '0', 'vd_appinstall', appMeta.appId, REMOTE_WGT],
                        45000
                    );
                    if (!/install completed/i.test(installRes.combined)) {
                        const err = new Error(installRes.combined || 'Install did not complete cleanly.');
                        err.kind = classifyInstallError(installRes.combined);
                        throw err;
                    }

                    try {
                        await execFileAsync(sdk.sdbBin, ['-s', target, 'shell', '0', 'rmfile', REMOTE_WGT], 5000);
                    } catch {
                        // Best-effort cleanup
                    }

                    if (shouldLaunch) {
                        emitLog('info', `Launching ${appMeta.name} on ${tv.alias}...`, { ip: tv.ip });
                        const launchRes = await execFileAsync(
                            sdk.sdbBin,
                            ['-s', target, 'shell', '0', 'was_execute', appMeta.appId],
                            12000
                        );
                        if (!/launched|resumed|successfully/i.test(launchRes.combined)) {
                            throw new Error(`Installed, but launch failed: ${launchRes.combined}`);
                        }
                    }

                    tv.lastDeployedAt = new Date().toISOString();
                    tv.lastDeployedVersion = appMeta.version;
                    upsertRegistryTv(reg, tv);
                    if (tv.duid) markDuidVerified(reg, profileName, tv.duid);
                    saveRegistry(reg);

                    emitLog('ok', `${appMeta.name} v${appMeta.version} is ${shouldLaunch ? 'live' : 'installed'} on ${tv.alias}!`, { ip: tv.ip });
                    const res = { ip: tv.ip, alias: tv.alias, status: 'deployed', duid: tv.duid };
                    activeJob.results.push(res);
                    broadcastEvent('tv_result', res);
                } catch (err) {
                    const kind = err.kind || classifyInstallError(err.message);
                    // Still save newly discovered DUID/model even if cert failed so user can copy DUID easily!
                    if (tv.duid) {
                        upsertRegistryTv(reg, tv);
                        saveRegistry(reg);
                    }
                    emitLog('err', `Deploy failed on ${tv.alias}: ${err.message}`, {
                        ip: tv.ip,
                        kind,
                        duid: tv.duid,
                        profile: profileName
                    });
                    const res = {
                        ip: tv.ip,
                        alias: tv.alias,
                        status: 'failed',
                        error: err.message,
                        kind,
                        duid: tv.duid,
                        profile: profileName
                    };
                    activeJob.results.push(res);
                    broadcastEvent('tv_result', res);
                }
            }
        }
    } finally {
        const summary = activeJob.results;
        activeJob = null;
        broadcastEvent('job_done', { results: summary });
    }
}

/* ---------- HTTP Helpers ---------- */

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let bytes = 0;
        req.on('data', (c) => {
            bytes += c.length;
            if (bytes > 65536) {
                req.destroy();
                reject(new Error('Body too large'));
                return;
            }
            chunks.push(c);
        });
        req.on('end', () => {
            if (chunks.length === 0) return resolve({});
            try {
                const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                resolve(parsed && typeof parsed === 'object' ? parsed : {});
            } catch {
                reject(new Error('Invalid JSON'));
            }
        });
        req.on('error', reject);
    });
}

function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
}

async function buildStatePayload() {
    const appMeta = readAppMetadata();
    const sdk = resolveSdkTools();
    const reg = loadRegistry();
    const localIfaces = getLocalLanInterfaces();
    const profilesInfo = await listSigningProfiles(sdk);
    const devices = buildMergedDeviceList(reg, localIfaces);

    return {
        app: appMeta,
        hostIps: localIfaces.map((x) => x.ip),
        primaryHostIp: localIfaces[0] ? localIfaces[0].ip : '',
        sdk: {
            hasTz: Boolean(sdk.tzBin),
            hasSdb: Boolean(sdk.sdbBin),
            hasCertManager: Boolean(sdk.certManagerApp)
        },
        profiles: profilesInfo.profiles,
        activeSystemProfile: profilesInfo.active,
        defaultProfile: reg.defaultProfile || profilesInfo.active || 'cleanframe',
        verifiedDuidsByProfile: reg.verifiedDuidsByProfile || {},
        devices,
        deployRunning: Boolean(activeJob && activeJob.running)
    };
}

/* ---------- HTTP Server ---------- */

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = url.pathname;

    try {
        if (req.method === 'GET' && pathname === '/') {
            const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(html);
            return;
        }

        if (req.method === 'GET' && pathname === '/api/events') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                Connection: 'keep-alive'
            });
            res.write(`event: connected\ndata: ${JSON.stringify({ deployRunning: Boolean(activeJob && activeJob.running) })}\n\n`);
            sseClients.add(res);
            req.on('close', () => sseClients.delete(res));
            return;
        }

        if (req.method === 'GET' && pathname === '/api/state') {
            sendJson(res, 200, await buildStatePayload());
            return;
        }

        if (req.method === 'POST' && pathname === '/api/scan') {
            await scanNetworkAndMerge();
            sendJson(res, 200, await buildStatePayload());
            return;
        }

        if (req.method === 'POST' && pathname === '/api/default-profile') {
            const body = await readJsonBody(req);
            const profile = String(body.profile || '').trim();
            const reg = loadRegistry();
            reg.defaultProfile = profile;
            saveRegistry(reg);
            sendJson(res, 200, await buildStatePayload());
            return;
        }

        if (req.method === 'POST' && pathname === '/api/tvs') {
            const body = await readJsonBody(req);
            const ip = String(body.ip || '').trim();
            if (!isIpv4(ip)) {
                sendJson(res, 400, { error: 'Please enter a valid IPv4 address (e.g. 10.0.0.20).' });
                return;
            }
            const reg = loadRegistry();
            const existing = reg.tvs.find((t) => t.ip === ip);
            const live = await fetchSamsungTvRestInfo(ip, 1500);
            if (live) liveCache.set(ip, live);

            upsertRegistryTv(reg, {
                ip,
                port: Number(body.port) || (existing && existing.port) || DEFAULT_SDB_PORT,
                alias: String(body.alias || '').trim() || (existing && existing.alias) || (live && live.name) || ip,
                mac: String(body.mac || '').trim() || (live && live.mac) || (existing && existing.mac) || '',
                modelName: (live && live.modelName) || (existing && existing.modelName) || '',
                signingProfile: body.signingProfile !== undefined
                    ? String(body.signingProfile).trim()
                    : ((existing && existing.signingProfile) || reg.defaultProfile || '')
            });
            saveRegistry(reg);
            sendJson(res, 200, await buildStatePayload());
            return;
        }

        const tvMatch = pathname.match(/^\/api\/tvs\/([^/]+)(?:\/([a-z-]+))?$/);
        if (tvMatch) {
            const ip = decodeURIComponent(tvMatch[1]);
            const action = tvMatch[2] || '';

            if (req.method === 'DELETE' && !action) {
                const reg = loadRegistry();
                reg.tvs = reg.tvs.filter((t) => t.ip !== ip);
                saveRegistry(reg);
                sendJson(res, 200, await buildStatePayload());
                return;
            }

            if (req.method === 'POST' && action === 'inspect') {
                const sdk = resolveSdkTools();
                const reg = loadRegistry();
                const saved = reg.tvs.find((t) => t.ip === ip);
                const port = (saved && saved.port) || DEFAULT_SDB_PORT;

                const live = await fetchSamsungTvRestInfo(ip, 1800);
                if (live) liveCache.set(ip, live);
                else liveCache.delete(ip);

                let sdbInfo = null;
                let sdbError = '';
                if (sdk.sdbBin) {
                    try {
                        sdbInfo = await connectSdbAndInspect(sdk.sdbBin, ip, port);
                    } catch (err) {
                        sdbError = err.message;
                    }
                }

                if (live || sdbInfo || saved) {
                    upsertRegistryTv(reg, {
                        ip,
                        port,
                        alias: (saved && saved.alias) || (live && live.name) || ip,
                        mac: (live && live.mac) || (saved && saved.mac) || '',
                        modelName: (live && live.modelName) || (sdbInfo && sdbInfo.modelName) || (saved && saved.modelName) || '',
                        duid: (sdbInfo && sdbInfo.duid) || (saved && saved.duid) || '',
                        platformVersion: (sdbInfo && sdbInfo.platformVersion) || (saved && saved.platformVersion) || '',
                        signingProfile: (saved && saved.signingProfile) || reg.defaultProfile || ''
                    });
                    saveRegistry(reg);
                }

                const state = await buildStatePayload();
                sendJson(res, 200, { ...state, sdbError, sdbConnected: Boolean(sdbInfo) });
                return;
            }

            if (req.method === 'POST' && (action === 'launch' || action === 'stop' || action === 'uninstall')) {
                const sdk = resolveSdkTools();
                if (!sdk.sdbBin) {
                    sendJson(res, 500, { error: 'Tizen `sdb` binary not found.' });
                    return;
                }
                const reg = loadRegistry();
                const saved = reg.tvs.find((t) => t.ip === ip);
                const target = `${ip}:${(saved && saved.port) || DEFAULT_SDB_PORT}`;
                const appMeta = readAppMetadata();

                await execFileAsync(sdk.sdbBin, ['connect', target], 8000);

                if (action === 'launch') {
                    const out = await execFileAsync(sdk.sdbBin, ['-s', target, 'shell', '0', 'was_execute', appMeta.appId], 10000);
                    emitLog('ok', `Launched ${appMeta.name} on ${(saved && saved.alias) || ip}.`);
                    sendJson(res, 200, { ok: true, output: out.combined });
                    return;
                }
                if (action === 'stop') {
                    const out = await execFileAsync(sdk.sdbBin, ['-s', target, 'shell', '0', 'was_kill', appMeta.appId], 8000);
                    emitLog('info', `Stopped ${appMeta.name} on ${(saved && saved.alias) || ip}.`);
                    sendJson(res, 200, { ok: true, output: out.combined });
                    return;
                }
                if (action === 'uninstall') {
                    try {
                        await execFileAsync(sdk.sdbBin, ['-s', target, 'shell', '0', 'was_kill', appMeta.appId], 5000);
                    } catch { /* ignore */ }
                    const out = await execFileAsync(sdk.sdbBin, ['-s', target, 'shell', '0', 'vd_appuninstall', appMeta.appId], 20000);
                    emitLog('info', `Uninstalled ${appMeta.name} from ${(saved && saved.alias) || ip}.`);
                    sendJson(res, 200, { ok: true, output: out.combined });
                    return;
                }
            }

            if (req.method === 'POST' && action === 'wake') {
                const reg = loadRegistry();
                const saved = reg.tvs.find((t) => t.ip === ip);
                const live = liveCache.get(ip);
                const mac = (saved && saved.mac) || (live && live.mac) || '';
                if (!mac) {
                    sendJson(res, 400, { error: 'No MAC address saved for this TV yet. Scan while it is powered on first.' });
                    return;
                }
                await sendWakeOnLan(mac, ip);
                emitLog('info', `Sent Wake-on-LAN magic packet to ${(saved && saved.alias) || ip} (${mac}).`);
                sendJson(res, 200, { ok: true, mac });
                return;
            }
        }

        if (req.method === 'POST' && pathname === '/api/deploy') {
            if (activeJob && activeJob.running) {
                sendJson(res, 409, { error: 'A deployment is already in progress.' });
                return;
            }
            const body = await readJsonBody(req);
            const ips = Array.isArray(body.ips) ? body.ips.map((x) => String(x).trim()).filter(isIpv4) : [];
            if (ips.length === 0) {
                sendJson(res, 400, { error: 'Select at least one TV to deploy to.' });
                return;
            }
            const shouldLaunch = body.launch !== false;
            runDeployJob(ips, shouldLaunch).catch((err) => {
                emitLog('err', `Deploy runner error: ${err.message}`);
            });
            sendJson(res, 202, { ok: true, started: true, ips });
            return;
        }

        if (req.method === 'POST' && pathname === '/api/open-cert-manager') {
            const sdk = resolveSdkTools();
            if (!sdk.certManagerApp) {
                sendJson(res, 404, { error: 'Tizen Certificate Manager app not found on this Mac.' });
                return;
            }
            const child = spawn('open', [sdk.certManagerApp], { detached: true, stdio: 'ignore' });
            child.unref();
            emitLog('info', 'Opened Tizen Certificate Manager.');
            sendJson(res, 200, { ok: true });
            return;
        }

        sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
        sendJson(res, 500, { error: err && err.message ? err.message : String(err) });
    }
});

server.listen(PORT, HOST, () => {
    const url = `http://${HOST}:${PORT}`;
    console.log('');
    console.log(`  Quiet Cinema — TV Device Manager GUI`);
    console.log(`  Open in browser: ${url}`);
    console.log(`  Press Ctrl+C to stop.`);
    console.log('');
    if (AUTO_OPEN && process.platform === 'darwin') {
        const child = spawn('open', [url], { detached: true, stdio: 'ignore' });
        child.unref();
    }
});

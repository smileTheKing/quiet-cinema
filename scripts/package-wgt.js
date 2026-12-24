#!/usr/bin/env node
'use strict';

/**
 * Quiet Cinema — Zero-Dependency Unsigned WGT Packager
 *
 * Reads MyProject/config.xml and MyProject/tizen_web_project.yaml,
 * packages only clean app assets into a valid ZIP-format .wgt archive
 * (dist/QuietCinema-v<version>-unsigned.wgt) plus dist/release.json.
 *
 * Works on macOS, Linux, and Windows without Tizen Studio or external npm packages.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECT_DIR = path.join(ROOT_DIR, 'MyProject');
const CONFIG_XML_PATH = path.join(PROJECT_DIR, 'config.xml');
const YAML_PATH = path.join(PROJECT_DIR, 'tizen_web_project.yaml');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

/* ---------- Pure-JS ZIP Builder (STORE / DEFLATE) ---------- */

const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
        let c = i;
        for (let k = 0; k < 8; k += 1) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[i] = c >>> 0;
    }
    return table;
})();

function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
        crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
    const d = date || new Date();
    const year = Math.max(1980, d.getFullYear());
    const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
    return { dosTime, dosDate };
}

/**
 * Create a standard ZIP buffer from entries: [{ name: 'js/main.js', data: Buffer }]
 */
function buildZipBuffer(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const { dosTime, dosDate } = dosDateTime(new Date());

    for (const entry of entries) {
        const nameStr = entry.name.replace(/\\/g, '/');
        const nameBuf = Buffer.from(nameStr, 'utf8');
        const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
        const deflated = zlib.deflateRawSync(raw, { level: 9 });
        const useDeflate = deflated.length < raw.length;
        const payload = useDeflate ? deflated : raw;
        const method = useDeflate ? 8 : 0;
        const crc = crc32(raw);

        // Local file header (30 bytes + name)
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6); // UTF-8 flag
        local.writeUInt16LE(method, 8);
        local.writeUInt16LE(dosTime, 10);
        local.writeUInt16LE(dosDate, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(payload.length, 18);
        local.writeUInt32LE(raw.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        local.writeUInt16LE(0, 28);

        localParts.push(local, nameBuf, payload);

        // Central directory header (46 bytes + name)
        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(method, 10);
        central.writeUInt16LE(dosTime, 12);
        central.writeUInt16LE(dosDate, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(payload.length, 20);
        central.writeUInt32LE(raw.length, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE(0, 38);
        central.writeUInt32LE(offset, 42);

        centralParts.push(central, nameBuf);
        offset += local.length + nameBuf.length + payload.length;
    }

    const centralBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralBuf, eocd]);
}

/* ---------- Project Metadata & File Collection ---------- */

function readAppMetadata() {
    const xml = fs.readFileSync(CONFIG_XML_PATH, 'utf8');
    const nameMatch = xml.match(/<name>([^<]+)<\/name>/i);
    const verMatch = xml.match(/<widget\b[^>]*\bversion="([^"]+)"/i);
    const appMatch = xml.match(/<tizen:application\b[^>]*\bid="([^"]+)"/i);
    const pkgMatch = xml.match(/<tizen:application\b[^>]*\bpackage="([^"]+)"/i);
    return {
        name: nameMatch ? nameMatch[1].trim() : 'Quiet Cinema',
        version: verMatch ? verMatch[1].trim() : '0.0.0',
        appId: appMatch ? appMatch[1].trim() : 'qyewUk8LBl.MyProject',
        packageId: pkgMatch ? pkgMatch[1].trim() : 'qyewUk8LBl'
    };
}

function readIncludedFiles() {
    const files = new Set(['config.xml']);
    try {
        const yaml = fs.readFileSync(YAML_PATH, 'utf8');
        let inFiles = false;
        for (const rawLine of yaml.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (/^files:\s*$/.test(line)) {
                inFiles = true;
                continue;
            }
            if (inFiles) {
                if (line.startsWith('- ')) {
                    const rel = line.slice(2).trim().replace(/^['"]|['"]$/g, '');
                    if (rel) files.add(rel);
                } else if (line && !line.startsWith('#')) {
                    inFiles = false;
                }
            }
        }
    } catch {
        // Fallback default list
        for (const rel of ['css/style.css', 'icon.png', 'images/tizen_32.png', 'index.html', 'js/apps.js', 'js/main.js']) {
            files.add(rel);
        }
    }
    return Array.from(files).sort();
}

function packageUnsignedWgt(outPath) {
    const meta = readAppMetadata();
    const relFiles = readIncludedFiles();
    const entries = [];

    for (const rel of relFiles) {
        const full = path.join(PROJECT_DIR, rel);
        if (!fs.existsSync(full)) {
            throw new Error(`Missing project file declared for packaging: ${rel}`);
        }
        entries.push({
            name: rel.replace(/\\/g, '/'),
            data: fs.readFileSync(full)
        });
    }

    const zipBuf = buildZipBuffer(entries);
    fs.mkdirSync(DIST_DIR, { recursive: true });
    const targetPath = outPath || path.join(DIST_DIR, `QuietCinema-v${meta.version}-unsigned.wgt`);
    fs.writeFileSync(targetPath, zipBuf);

    const sha256 = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const releaseManifest = {
        name: meta.name,
        version: meta.version,
        appId: meta.appId,
        packageId: meta.packageId,
        file: path.basename(targetPath),
        sizeBytes: zipBuf.length,
        sha256,
        files: relFiles,
        builtAt: new Date().toISOString()
    };
    fs.writeFileSync(path.join(DIST_DIR, 'release.json'), JSON.stringify(releaseManifest, null, 2) + '\n', 'utf8');

    return { meta, targetPath, releaseManifest };
}

if (require.main === module) {
    const { meta, targetPath, releaseManifest } = packageUnsignedWgt();
    console.log(`Packaged ${meta.name} v${meta.version} -> ${path.relative(ROOT_DIR, targetPath)} (${(releaseManifest.sizeBytes / 1024).toFixed(1)} KB, ${releaseManifest.files.length} files)`);
}

module.exports = { buildZipBuffer, readAppMetadata, readIncludedFiles, packageUnsignedWgt };

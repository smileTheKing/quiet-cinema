#!/usr/bin/env node
'use strict';

/**
 * Cross-platform Samsung Tizen SDB fetcher for CI & local builds (macOS & Windows).
 * Uses Node's built-in fetch + pure-JS ZIP extraction (zero shell `curl`/`unzip` dependencies).
 */

const fs = require('fs');
const path = require('path');
const { readZipEntries } = require('../installer-app/lib/wgt-signer');

const BASE_URL = 'https://download.tizen.org/sdk/tizenstudio/official/binary/';
const BIN_DIR = path.resolve(__dirname, '..', 'installer-app', 'bin');

async function main() {
    const platform = process.argv[2] || (process.platform === 'win32' ? 'win' : 'mac');
    fs.mkdirSync(BIN_DIR, { recursive: true });

    const pattern = platform === 'win'
        ? /sdb_([0-9.]+)_windows-64\.zip/g
        : /sdb_([0-9.]+)_macos-64\.zip/g;
    const targetName = platform === 'win' ? 'sdb.exe' : 'sdb';

    console.log(`Fetching Tizen SDB index for ${platform}...`);
    const indexRes = await fetch(BASE_URL);
    if (!indexRes.ok) {
        throw new Error(`Failed to fetch Tizen binary index: HTTP ${indexRes.status}`);
    }
    const html = await indexRes.text();
    const matches = [];
    for (const m of html.matchAll(pattern)) {
        matches.push({ file: m[0], ver: m[1] });
    }
    if (matches.length === 0) {
        throw new Error(`No matching SDB archive found for platform "${platform}"`);
    }

    matches.sort((a, b) => a.ver.localeCompare(b.ver, undefined, { numeric: true }));
    const latest = matches[matches.length - 1];
    const zipUrl = `${BASE_URL}${latest.file}`;
    console.log(`Downloading ${zipUrl}...`);

    const zipRes = await fetch(zipUrl);
    if (!zipRes.ok) {
        throw new Error(`Failed to download ${latest.file}: HTTP ${zipRes.status}`);
    }
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    const entries = readZipEntries(zipBuf);
    const sdbEntry = entries.find((e) => path.posix.basename(e.name).toLowerCase() === targetName);
    if (!sdbEntry) {
        throw new Error(`${targetName} not found inside ${latest.file}`);
    }

    const outPath = path.join(BIN_DIR, targetName);
    fs.writeFileSync(outPath, sdbEntry.data);
    if (platform !== 'win') {
        fs.chmodSync(outPath, 0o755);
    }
    console.log(`Extracted ${targetName} (${(sdbEntry.data.length / 1024).toFixed(1)} KB) -> ${outPath}`);
}

main().catch((err) => {
    console.error('fetch-sdb error:', err.message);
    process.exitCode = 1;
});

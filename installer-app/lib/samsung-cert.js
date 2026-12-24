'use strict';

/**
 * Samsung Developer Certificate Manager (Zero Tizen Studio)
 *
 * Manages per-user Author & Distributor certificates in the app data directory:
 *   - Generates RSA-2048 keys and PKCS#10 CSRs (embedding all TV DUIDs for Samsung CA)
 *   - Exchanges a Samsung Account OAuth access_token + userId with Samsung's Certificate Authority
 *   - Also supports importing existing author.p12 / distributor.p12 (or local Tizen profiles)
 *   - Tracks registered TV DUIDs so the user only signs in once per computer / new TV
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { execFile } = require('child_process');
const { SAMSUNG_VD_AUTHOR_CA_PEM, SAMSUNG_VD_DISTRIBUTOR_CA_PEM } = require('./samsung-ca-chain');

const SAMSUNG_OAUTH_CONFIG = {
    // Official Samsung Certificate Extension OAuth & VD CA endpoints
    serviceId: 'v285zxnl3h',
    callbackPort: 4794,
    callbackPath: '/signin/callback',
    redirectUri: 'http://localhost:4794/signin/callback',
    signInUrl: 'https://account.samsung.com/mobile/account/check.do',
    authorCaUrl: 'https://svdca.samsungqbe.com/apis/v3/authors',
    distributorCaUrl: 'https://svdca.samsungqbe.com/apis/v3/distributors'
};

function execFileAsync(bin, args, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error((stderr || stdout || err.message || '').trim()));
                return;
            }
            resolve({ stdout: stdout || '', stderr: stderr || '' });
        });
    });
}

function getCertStorePaths(userDataDir) {
    const dir = path.join(userDataDir, 'certs');
    return {
        dir,
        metaFile: path.join(dir, 'cert-meta.json'),
        authorKey: path.join(dir, 'author.key.pem'),
        authorCert: path.join(dir, 'author.crt.pem'),
        distributorKey: path.join(dir, 'distributor.key.pem'),
        distributorCert: path.join(dir, 'distributor.crt.pem')
    };
}

function loadCertMeta(userDataDir) {
    const paths = getCertStorePaths(userDataDir);
    try {
        const meta = JSON.parse(fs.readFileSync(paths.metaFile, 'utf8'));
        const hasFiles =
            fs.existsSync(paths.authorKey) &&
            fs.existsSync(paths.authorCert) &&
            fs.existsSync(paths.distributorKey) &&
            fs.existsSync(paths.distributorCert);
        return {
            ready: hasFiles,
            duids: Array.isArray(meta.duids) ? meta.duids : [],
            source: meta.source || 'samsung-account',
            updatedAt: meta.updatedAt || '',
            accountEmail: meta.accountEmail || ''
        };
    } catch {
        return { ready: false, duids: [], source: '', updatedAt: '', accountEmail: '' };
    }
}

function saveCertMeta(userDataDir, meta) {
    const paths = getCertStorePaths(userDataDir);
    fs.mkdirSync(paths.dir, { recursive: true });
    fs.writeFileSync(paths.metaFile, JSON.stringify(meta, null, 2) + '\n', 'utf8');
}

function ensureCertChain(leafOrChainPem, intermediateCaPem) {
    const count = (String(leafOrChainPem || '').match(/-----BEGIN CERTIFICATE-----/g) || []).length;
    if (count === 1 && intermediateCaPem) {
        return `${leafOrChainPem.trim()}\n${intermediateCaPem.trim()}\n`;
    }
    return leafOrChainPem;
}

function loadSigningMaterials(userDataDir) {
    const paths = getCertStorePaths(userDataDir);
    if (
        !fs.existsSync(paths.authorKey) ||
        !fs.existsSync(paths.authorCert) ||
        !fs.existsSync(paths.distributorKey) ||
        !fs.existsSync(paths.distributorCert)
    ) {
        return null;
    }
    return {
        authorKeyPem: fs.readFileSync(paths.authorKey, 'utf8'),
        authorCertChainPem: ensureCertChain(fs.readFileSync(paths.authorCert, 'utf8'), SAMSUNG_VD_AUTHOR_CA_PEM),
        distributorKeyPem: fs.readFileSync(paths.distributorKey, 'utf8'),
        distributorCertChainPem: ensureCertChain(fs.readFileSync(paths.distributorCert, 'utf8'), SAMSUNG_VD_DISTRIBUTOR_CA_PEM)
    };
}

function buildSamsungOAuthUrl() {
    const params = new URLSearchParams({
        serviceID: SAMSUNG_OAUTH_CONFIG.serviceId,
        actionID: 'StartOAuth2',
        accessToken: 'Y',
        redirect_uri: SAMSUNG_OAUTH_CONFIG.redirectUri
    });
    return `${SAMSUNG_OAUTH_CONFIG.signInUrl}?${params.toString()}`;
}

function extractAuthFromParams(params) {
    if (!params) return null;
    const get = (k) => (typeof params.get === 'function' ? params.get(k) : params[k]) || '';

    // Samsung StartOAuth2&accessToken=Y often returns a JSON object in the `code` parameter
    const rawCode = get('code');
    if (rawCode && rawCode.trim().startsWith('{')) {
        try {
            const parsed = JSON.parse(rawCode);
            if (parsed.access_token) {
                return {
                    accessToken: parsed.access_token,
                    userId: parsed.userId || parsed.user_id || get('userId') || '',
                    email: parsed.inputEmailID || parsed.email || get('inputEmailID') || ''
                };
            }
        } catch {
            // Fall through to direct params
        }
    }

    const accessToken = get('access_token') || get('accessToken') || '';
    if (!accessToken) return null;
    return {
        accessToken,
        userId: get('userId') || get('user_id') || '',
        email: get('inputEmailID') || get('email') || ''
    };
}

function parseOAuthCallbackUrl(rawUrl) {
    try {
        const url = new URL(rawUrl);
        const fromQuery = extractAuthFromParams(url.searchParams);
        if (fromQuery) return fromQuery;
        const hashParams = new URLSearchParams((url.hash || '').replace(/^#/, ''));
        return extractAuthFromParams(hashParams);
    } catch {
        return null;
    }
}

function generateRsaKeyPairPem() {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' }
    });
    return privateKey;
}

async function generateCsrWithOpenSsl(keyPath, subject, sanUris = []) {
    const tmpCfg = `${keyPath}.cnf`;
    const cfgLines = [
        '[req]',
        'distinguished_name = req_distinguished_name',
        'prompt = no',
        ...(sanUris.length > 0 ? ['req_extensions = v3_req'] : []),
        '',
        '[req_distinguished_name]',
        `CN = ${subject}`
    ];
    if (sanUris.length > 0) {
        cfgLines.push('', '[v3_req]', 'subjectAltName = @alt_names', '', '[alt_names]');
        sanUris.forEach((uri, idx) => {
            cfgLines.push(`URI.${idx + 1} = ${uri}`);
        });
    }
    fs.writeFileSync(tmpCfg, cfgLines.join('\n') + '\n', 'utf8');
    try {
        const { stdout } = await execFileAsync('openssl', [
            'req', '-new', '-sha256', '-key', keyPath, '-config', tmpCfg
        ]);
        return stdout.trim();
    } finally {
        try { fs.unlinkSync(tmpCfg); } catch { /* ignore */ }
    }
}

function postMultipartCsr(endpointUrl, { accessToken, userId, csrPem, extraFields = {} }) {
    return new Promise((resolve, reject) => {
        const boundary = `----QuietCinemaBoundary${crypto.randomBytes(8).toString('hex')}`;
        const parts = [];
        const addField = (name, value) => {
            parts.push(
                `--${boundary}\r\n` +
                `Content-Disposition: form-data; name="${name}"\r\n\r\n` +
                `${value}\r\n`
            );
        };
        addField('access_token', accessToken);
        if (userId) addField('user_id', userId);
        addField('platform', 'VD');
        for (const [k, v] of Object.entries(extraFields)) {
            addField(k, v);
        }
        parts.push(
            `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="csr"; filename="request.csr"\r\n` +
            `Content-Type: application/octet-stream\r\n\r\n` +
            `${csrPem}\r\n` +
            `--${boundary}--\r\n`
        );

        const body = Buffer.from(parts.join(''), 'utf8');
        const url = new URL(endpointUrl);

        const req = https.request({
            hostname: url.hostname,
            port: url.port || 443,
            path: url.pathname,
            method: 'POST',
            headers: {
                'Content-Type': `multipart/form-data; boundary=${boundary}`,
                'Content-Length': body.length
            },
            timeout: 20000
        }, (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
                const text = Buffer.concat(chunks).toString('utf8');
                if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300 && text.includes('BEGIN CERTIFICATE')) {
                    resolve(text.trim());
                } else {
                    reject(new Error(`Samsung CA returned HTTP ${res.statusCode}: ${text.slice(0, 240)}`));
                }
            });
        });

        req.on('timeout', () => {
            req.destroy();
            reject(new Error('Samsung Certificate Authority timed out.'));
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

/**
 * Request signed Samsung Author + Distributor certificates for the given DUID list.
 * Reuses existing author key/cert if already present so existing TVs update seamlessly.
 */
async function provisionSamsungCertificates(userDataDir, { accessToken, userId, email, duids }) {
    const paths = getCertStorePaths(userDataDir);
    fs.mkdirSync(paths.dir, { recursive: true });

    const existingMeta = loadCertMeta(userDataDir);
    const mergedDuids = Array.from(new Set([...(existingMeta.duids || []), ...(duids || [])].filter(Boolean)));
    if (mergedDuids.length === 0) {
        throw new Error('At least one TV DUID is required to issue a Samsung Distributor Certificate.');
    }

    // 1. Author certificate (reuse if already issued so TV doesn't require uninstall)
    if (!fs.existsSync(paths.authorKey) || !fs.existsSync(paths.authorCert)) {
        const authorKeyPem = generateRsaKeyPairPem();
        fs.writeFileSync(paths.authorKey, authorKeyPem, { mode: 0o600 });
        const authorCsr = await generateCsrWithOpenSsl(paths.authorKey, 'QuietCinemaUser');
        const authorCertPem = await postMultipartCsr(SAMSUNG_OAUTH_CONFIG.authorCaUrl, {
            accessToken,
            userId,
            csrPem: authorCsr
        });
        fs.writeFileSync(paths.authorCert, authorCertPem + '\n', 'utf8');
    }

    // 2. Distributor certificate (always regenerated with full DUID list)
    const distKeyPem = generateRsaKeyPairPem();
    fs.writeFileSync(paths.distributorKey, distKeyPem, { mode: 0o600 });
    const sanUris = [
        'URN:tizen:packageid=',
        ...mergedDuids.map((d) => `URN:tizen:deviceid=${d}`)
    ];
    const distCsr = await generateCsrWithOpenSsl(paths.distributorKey, 'TizenSDK', sanUris);
    const distCertPem = await postMultipartCsr(SAMSUNG_OAUTH_CONFIG.distributorCaUrl, {
        accessToken,
        userId,
        csrPem: distCsr,
        extraFields: { privilege_level: 'Public' }
    });
    fs.writeFileSync(paths.distributorCert, distCertPem + '\n', 'utf8');

    const meta = {
        ready: true,
        duids: mergedDuids,
        source: 'samsung-account',
        accountEmail: email || existingMeta.accountEmail || '',
        updatedAt: new Date().toISOString()
    };
    saveCertMeta(userDataDir, meta);
    return meta;
}

/**
 * Import an existing author.p12 + distributor.p12 pair (e.g. from SamsungCertificate/cleanframe)
 * into the local PEM store using OpenSSL.
 */
async function importP12Certificates(userDataDir, { authorP12, authorPassword, distributorP12, distributorPassword, duids = [] }) {
    const paths = getCertStorePaths(userDataDir);
    fs.mkdirSync(paths.dir, { recursive: true });

    const extractP12 = async (p12Path, pass) => {
        const legacyArgs = ['-legacy'];
        const tryExtract = async (extra) => {
            const key = await execFileAsync('openssl', ['pkcs12', ...extra, '-in', p12Path, '-nocerts', '-nodes', '-passin', `pass:${pass}`]);
            const certs = await execFileAsync('openssl', ['pkcs12', ...extra, '-in', p12Path, '-nokeys', '-passin', `pass:${pass}`]);
            return { keyPem: key.stdout, certPem: certs.stdout };
        };
        try {
            return await tryExtract(legacyArgs);
        } catch {
            return await tryExtract([]);
        }
    };

    const author = await extractP12(authorP12, authorPassword);
    const dist = await extractP12(distributorP12, distributorPassword);

    fs.writeFileSync(paths.authorKey, author.keyPem, { mode: 0o600 });
    fs.writeFileSync(paths.authorCert, author.certPem, 'utf8');
    fs.writeFileSync(paths.distributorKey, dist.keyPem, { mode: 0o600 });
    fs.writeFileSync(paths.distributorCert, dist.certPem, 'utf8');

    const meta = {
        ready: true,
        duids: Array.from(new Set(duids.filter(Boolean))),
        source: 'imported-p12',
        accountEmail: '',
        updatedAt: new Date().toISOString()
    };
    saveCertMeta(userDataDir, meta);
    return meta;
}

module.exports = {
    SAMSUNG_OAUTH_CONFIG,
    getCertStorePaths,
    loadCertMeta,
    loadSigningMaterials,
    buildSamsungOAuthUrl,
    extractAuthFromParams,
    parseOAuthCallbackUrl,
    provisionSamsungCertificates,
    importP12Certificates
};

<div align="center">

<img src="installer-app/build/icon.png" alt="Quiet Cinema" width="112" height="112" />

# Quiet Cinema

**A calm, ad-free home screen launcher for Samsung Smart TVs — with a zero-coding Mac & Windows installer.**

[![Latest Release](https://img.shields.io/github/v/release/smileTheKing/quiet-cinema?style=for-the-badge&color=0071E3&label=Release)](https://github.com/smileTheKing/quiet-cinema/releases/latest)
[![Build Status](https://img.shields.io/github/actions/workflow/status/smileTheKing/quiet-cinema/release.yml?style=for-the-badge&label=Build)](https://github.com/smileTheKing/quiet-cinema/actions)
[![Downloads](https://img.shields.io/github/downloads/smileTheKing/quiet-cinema/total?style=for-the-badge&color=248A3D)](https://github.com/smileTheKing/quiet-cinema/releases)
[![Platforms](https://img.shields.io/badge/Platforms-macOS%20%7C%20Windows%20%7C%20Tizen%206.5%2B-5E768C?style=for-the-badge)](#install-on-your-samsung-tv)

[Download Latest Release](https://github.com/smileTheKing/quiet-cinema/releases/latest) · [Website](https://smiletheking.github.io/quiet-cinema/) · [Home Multi-TV Guide](HOME_DEPLOY.md)

<br />

<img src="docs/screenshots/tv-home.png" alt="Quiet Cinema TV Home Screen" width="100%" />

</div>

---

## 🖼️ More Views

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/tv-ambient.png" alt="Quiet Cinema Aurora Ambient Screensaver" width="100%" /><br />
      <sub><strong>Ambient Screensavers</strong> — OLED-safe Aurora, Fireplace, Word Clock, Flip Clock &amp; more</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/tv-customize.png" alt="Quiet Cinema Customize & App Rail" width="100%" /><br />
      <sub><strong>Customize &amp; Bloat Filter</strong> — Reorder tiles, scan TV apps, hide bloatware &amp; tune night dimming</sub>
    </td>
  </tr>
</table>

---

## ✨ What You Get

| Feature | Description |
| :--- | :--- |
| 📺 **Ad-Free App Rail** | Pin only the streaming apps and HDMI inputs you actually use — with automatic Samsung bloatware filtering. |
| 🌙 **Automatic Night Dimming** | Softens screen brightness after sunset using your TV's local time zone (zero location permissions or API keys). |
| 🖼️ **8 OLED-Safe Screensavers** | Classic drifting clock, Aurora, Fireplace, Word Clock, Night Sky, Flip Clock, Now Showing marquee, and Retro Bounce. |
| ⚡ **2-Minute Desktop Installer** | Native macOS & Windows installer auto-discovers TVs on Wi-Fi, handles Samsung Account signing automatically, and installs without Tizen Studio. |
| 🏠 **Multi-TV Home Support** | Easily deploy and update Quiet Cinema across every Samsung Smart TV in your home. |
| 🔒 **Private & Open Source** | Runs 100% locally on your TV with zero ads, zero telemetry, and clean readable code. |

---

## 🚀 Install on Your Samsung TV

No programming knowledge, no terminal, and no Tizen Studio required.

### 1. Download Quiet Cinema Installer
Grab the latest installer from [**GitHub Releases**](https://github.com/smileTheKing/quiet-cinema/releases/latest):
- **macOS:** `Quiet Cinema Installer-*.dmg`
- **Windows:** `Quiet Cinema Installer-*.exe`
- **Advanced (Apps2Samsung / TizenBrew):** `QuietCinema-v*-unsigned.wgt`

### 2. Follow the 4-Step Guided Setup
1. **Prepare TV:** Open **Apps** on your Samsung TV → press **`12345`** on your remote → turn **Developer Mode ON** → enter the Wi-Fi IP shown in the installer → hold Power ~4 seconds to restart the TV.
2. **Choose Your TV:** The installer automatically finds every Samsung TV on your home Wi-Fi.
3. **Verify with Samsung:** Sign in once on Samsung's official login page so the installer can automatically generate and sign your TV certificate.
4. **Click Install:** Quiet Cinema installs and launches automatically on your TV.

> **Tip — Pin to your Samsung Home bar:** Open **Apps** on your TV, highlight **Quiet Cinema**, hold **Select**, and choose **Add to Home**. You can turn Developer Mode back off afterward and Quiet Cinema stays installed.

---

## 🛠️ For Developers & Power Users

### Repository Layout
```text
├── MyProject/                 # Quiet Cinema Samsung Tizen TV web app
├── installer-app/             # Consumer Electron desktop installer (Mac & Windows)
│   ├── lib/wgt-signer.js      # Pure-Node W3C XMLDSig RSA-SHA512 .wgt signer
│   ├── lib/samsung-cert.js    # Samsung Account OAuth + VD CA certificate provisioning
│   ├── lib/tv-engine.js       # LAN TV discovery, SDB inspection & install pipeline
│   └── renderer/index.html    # Clean light macOS Setup Assistant UI
├── scripts/
│   ├── package-wgt.js         # Zero-dependency unsigned .wgt release packager
│   └── fetch-sdb.js           # Cross-platform Samsung SDB downloader for CI
├── tv-manager/                # Local browser GUI for managing multiple home TVs
├── tv-remote/                 # Optional phone web remote & Auto-Return Guardian
└── docs/                      # GitHub Pages download landing page
```

### Build & Run Locally
```bash
# 1. Package clean unsigned .wgt
node scripts/package-wgt.js

# 2. Run the desktop installer in dev mode
cd installer-app
npm install
npm run prepare-assets
npm start
```

### Multi-TV CLI & Local Web Manager
If you already have Tizen CLI (`tz`) & `sdb` installed locally, you can also manage all TVs in your home with:
- **Interactive CLI Wizard:** `node home-deploy.js` (or `node home-deploy.js --all`)
- **Local Web GUI:** `node tv-manager/server.js --open`
- **Full Guide:** See [HOME_DEPLOY.md](HOME_DEPLOY.md)

---

## ❓ FAQ

- **Which Samsung TVs are supported?** Samsung Smart TVs running **Tizen 6.5+** (most 2022–2026 Crystal UHD, QLED, Neo QLED, Mini LED, and OLED models).
- **Why does macOS/Windows warn about an unidentified developer?** This is a free open-source community release without a paid commercial code-signing certificate yet. On macOS, right-click the app → **Open**; on Windows, click **More info → Run anyway**.

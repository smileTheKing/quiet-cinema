# Quiet Cinema

A calm, ad-free home screen launcher for Samsung Smart TVs (Tizen 6.5+) with ambient OLED screensavers, automatic night dimming, and a zero-coding desktop installer for macOS & Windows.

---

## Install on Your Samsung TV (No Coding Required)

1. Go to [**Releases**](../../releases/latest) and download **Quiet Cinema Installer** for your computer:
   - **macOS:** `Quiet Cinema Installer-*.dmg`
   - **Windows:** `Quiet Cinema Installer-*.exe`
2. Open the installer on the same home Wi-Fi as your Samsung TV.
3. Follow the 4-step on-screen guide:
   - Turn on Developer Mode on your TV (`Apps` → `12345` → `ON` → enter the IP shown in the app → restart TV)
   - Select your TV
   - Sign in once with your Samsung Account
   - Click **Install Quiet Cinema**

*(Advanced users who already use Apps2Samsung or TizenBrew can also grab `QuietCinema-v*-unsigned.wgt` directly from Releases.)*

---

## Project Structure

- `MyProject/` — Quiet Cinema Samsung Tizen TV web app
- `installer-app/` — Consumer desktop installer (Electron + pure-Node XMLDSig signer + automatic Samsung certificate provisioning)
- `scripts/package-wgt.js` — Zero-dependency unsigned `.wgt` release packager
- `tv-manager/` — Local web GUI for managing multiple home TVs
- `tv-remote/` — Optional phone web remote & Auto-Return Guardian
- `docs/` — GitHub Pages download landing page

## Building Locally

```bash
# Package unsigned .wgt
node scripts/package-wgt.js

# Run the desktop installer in dev mode
cd installer-app
npm install
npm run prepare-assets
npm start
```

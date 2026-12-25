# Quiet Cinema Installer (Desktop App)

Standalone macOS & Windows installer for non-technical Samsung Tizen TV owners.

## Running Locally (Dev)

```bash
cd installer
npm install
npm run prepare-assets
npm start
```

## Bundling `sdb` for Public Releases

Place the platform `sdb` binaries (from Tizen SDK) in:
- `installer/bin/darwin-arm64/sdb` (Apple Silicon Mac)
- `installer/bin/darwin-x64/sdb` (Intel Mac)
- `installer/bin/win32-x64/sdb.exe` (Windows)

Then build distributable installers:
```bash
npm run build:mac   # outputs release/Quiet Cinema Installer-*.dmg
npm run build:win   # outputs release/Quiet Cinema Installer-*.exe
```

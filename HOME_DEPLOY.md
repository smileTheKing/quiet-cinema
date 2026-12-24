# Deploying Quiet Cinema to Samsung TVs in Your Home

You can deploy **Quiet Cinema** to one or multiple Samsung Tizen TVs on your home Wi-Fi using the interactive home installer wizard.

## Quick Start

### Option A — Visual GUI (Recommended)
- **From Finder:** Double-click **`Quiet Cinema Manager.command`**
- **From Terminal:**
  ```bash
  node tv-manager/server.js --open
  ```
  Opens a local web GUI at `http://127.0.0.1:3456` to scan your Wi-Fi, inspect TVs & DUIDs, choose per-TV signing profiles, open Certificate Manager, launch/stop/wake/uninstall Quiet Cinema, and deploy with live streaming logs.

### Option B — Terminal Wizard
- **From Finder:** Double-click **`Deploy Quiet Cinema.command`**
- **From Terminal:**
  ```bash
  node home-deploy.js
  ```

The wizard will:
1. Auto-discover all Samsung Tizen TVs on your home Wi-Fi (plus any TVs you saved earlier in `home-tvs.json`).
2. Check each TV's **Developer Mode** and **Host PC IP** against your Mac's current LAN IP.
3. Connect over SDB and read each TV's real **Tizen DUID**.
4. Build and sign `MyProject/Debug/MyProject.wgt` **once per signing profile**, then install and launch Quiet Cinema on every TV you selected.

---

## First-Time Setup for Each New Samsung TV

Every Samsung TV you want to deploy to needs two one-time steps:

### 1. Enable Developer Mode on the TV
1. Open **Smart Hub → Apps** on the TV.
2. Type **`12345`** on the remote (on a Smart Remote, press the **`123`** button to open the number pad).
3. Turn **Developer Mode → ON**.
4. Set **Host PC IP** to your Mac's LAN IP (shown at the top of `home-deploy.js`).
5. Press **OK** and **reboot the TV** (hold the Power button ~4 seconds until the Samsung logo appears).

### 2. Add the TV's DUID to Your Samsung Distributor Certificate
Samsung TVs only install apps whose Distributor Certificate includes that TV's unique **DUID**. One Distributor Certificate (your `cleanframe` profile) can hold **up to 50 TV DUIDs** at once, so all TVs in your home can share one profile and one build:

1. Run `node home-deploy.js` (or `node home-deploy.js --duid <TV_IP>`) — it reads the TV's DUID and can copy it straight to your clipboard.
2. Open **VS Code → Command Palette (`Cmd+Shift+P`) → `Tizen: Certificate Manager`**.
3. Open your **`cleanframe`** Samsung certificate profile → **Distributor Certificate**.
4. Add the new TV's DUID **without removing your existing TV DUIDs**, then sign in with your Samsung Account to regenerate `distributor.p12`.
5. Back in the wizard, press **`r`** to re-sign and install immediately.

---

## Useful CLI Commands (After Initial Setup)

Once your TVs are saved in `home-tvs.json`, you can update them in a single command:

```bash
# Deploy a new build to ALL saved TVs in your home
node home-deploy.js --all

# Scan your home Wi-Fi and inspect Developer Mode / IP status
node home-deploy.js --scan

# Deploy to specific TV(s) by saved room name or IP
node home-deploy.js --tv "Living Room" --tv "Bedroom"
node home-deploy.js --tv 10.0.0.15

# Grab & copy a TV's DUID to your clipboard
node home-deploy.js --duid 10.0.0.15

# Use a different signing profile or skip auto-launching
node home-deploy.js --all --profile cleanframe --no-launch
```

---

## Keeping Quiet Cinema Installed Permanently

- **After installing**, Quiet Cinema appears under **Apps** on the TV. Highlight it, hold **Select**, and choose **Add to Home** to pin it to the main Samsung Home bar.
- **Turning Developer Mode OFF:** Your installed app stays on the TV even if you turn Developer Mode back off (you only need Developer Mode ON again when pushing a new update).
- **Optional Remote & Auto-Return Guardian (`tv-remote`):** To run the phone remote / auto-return server for a specific TV, pass its IP and MAC from `home-tvs.json`:
  ```bash
  TV_IP=10.0.0.15 TV_MAC=AA:BB:CC:DD:EE:FF PORT=3031 node tv-remote/server.js
  ```

# IBMS - Production Build Guide

## Tech Stack & Packaging Choice

**Your stack:** Electron + Node.js + SQLite (better-sqlite3) + JavaScript

**Recommended tool:** **electron-builder** — the standard for Electron apps.

**Why electron-builder:**
- Native to Electron; handles ASAR packing, native modules, Chromium bundling
- Produces single .exe (portable) or installer (NSIS)
- No dev environment needed on target machines
- User data stored in `%APPDATA%\ibms` — survives reinstall/update
- Actively maintained, used by VS Code, Slack, Discord

---

## Build Commands

| Command | Output | Use case |
|---------|--------|----------|
| `npm run build` | `dist/IBMS-1.0.0-Portable.exe` | Single file, copy & run anywhere |
| `npm run build:installer` | `dist/IBMS-Setup-1.0.0.exe` | Installer with shortcuts, uninstaller |
| `npm run build:all` | Both | Build portable + installer |

---

## Folder Structure (Production)

```
IBMS/
├── src/                    # App source (bundled into app.asar)
│   ├── main/               # Electron main process
│   ├── renderer/           # UI (HTML, CSS, JS)
│   └── database/           # Schema, init
├── package.json
├── build.bat               # Run as Admin for first build
├── build_inner.bat         # Actual build script
└── dist/                   # Build output
    ├── IBMS-1.0.0-Portable.exe   # Portable
    ├── IBMS-Setup-1.0.0.exe      # Installer
    └── win-unpacked/             # Unpacked app (for debugging)
```

**User data (persists across reinstalls):**
```
%APPDATA%\ibms\ibms_data\ibms.db   # SQLite database
%APPDATA%\ibms\                    # Other app data
```

---

## How It Compiles to a Single EXE

1. **electron-builder** downloads Electron runtime (Chromium + Node.js)
2. **ASAR** packs your `src/` and `node_modules` into `app.asar`
3. **better-sqlite3** stays unpacked (native .node binary)
4. **Portable:** Everything bundled into one .exe (self-extracting)
5. **Installer:** NSIS wraps the app into a setup wizard

No separate compilation step — JavaScript runs in Electron's V8.

---

## Professional Installer (NSIS)

Already configured in `package.json`:

- **Custom install path** — user can choose
- **Desktop shortcut** — created automatically
- **Start Menu shortcut** — under "IBMS"
- **Uninstaller** — Add/Remove Programs
- **Data preserved** — `deleteAppDataOnUninstall: false`

To add a custom icon:
1. Create `build-resources/` folder
2. Add `icon.ico` (256×256 recommended)
3. Uncomment icon paths in `package.json` build config

---

## Production Tips

### 1. Reduce EXE Size (~180–220 MB typical for Electron)

```json
// package.json - exclude unneeded files
"build": {
  "files": ["src/**/*", "package.json"],
  "extraMetadata": {
    "main": "src/main/main.js"
  }
}
```

- Remove `preview/`, `company-settings-preview/` from build if not needed
- Use `asar: true` (default) — smaller than unpacked
- **Locale pruning:** Add to `package.json`:
  ```json
  "build": {
    "electronDist": "node_modules/electron/dist",
    "electronVersion": "28.3.3"
  }
  ```
  Then prune locales: delete `node_modules/electron/dist/locales/*` except `en-US.pak` (saves ~15 MB). Do this in a postinstall script if needed.

### 2. Hide Console

Electron GUI apps **do not show a console** by default when packaged. The `.exe` is built as a Windows GUI subsystem. No action needed.

If you ever see a console, ensure `package.json` has `"main": "src/main/main.js"` and you're not using `electron .` in production.

### 3. Improve Startup Speed

- **Already done:** `show: false` + `once('ready-to-show')` — window appears when ready
- **Lazy load** heavy pages (e.g. reports) on first visit
- **Disable DevTools** in production: `mainWindow.webContents.openDevTools()` — ensure this is never called in production code
- **V8 snapshot:** electron-builder uses it by default for faster startup

### 4. Avoid Antivirus False Positives

- **Code signing** (recommended for distribution): Purchase an EV or OV code signing certificate (~$200–400/year). Sign with:
  ```bash
  # After obtaining certificate
  npm run build:installer
  signtool sign /f your-cert.pfx /p password dist/IBMS-Setup-1.0.0.exe
  ```
- **Without signing:** Some AVs may flag new/unsigned Electron apps. Mitigations:
  - Submit to [VirusTotal](https://www.virustotal.com) — vendors often whitelist after review
  - Use a known publisher name in `package.json` `"author": "Your Company"`
  - Build on a clean machine to avoid bundling dev tools
  - Consider [SmartScreen](https://docs.microsoft.com/en-us/windows/security/threat-protection/windows-defender-smartscreen/) — signed apps get reputation faster

### 5. Fully Offline

- All dependencies (Electron, Node, Chromium) are bundled
- SQLite database is local
- No network calls required
- Works on air-gapped machines

---

## Build Steps (Production)

**Important:** The `dist/` folder contains a **snapshot** of your code at build time. After any code change, you must **rebuild** — running the old .exe will show old code.

1. **Prerequisites:** Node.js 18+ installed
2. **Install:** `npm install`
3. **Build:** Run `build.bat` (as Administrator first time) or:
   ```bash
   npm run build          # Portable EXE
   npm run build:installer # Installer
   ```
4. **Output:** `dist/IBMS-1.0.0-Portable.exe` or `dist/IBMS-Setup-1.0.0.exe`
5. **Distribute:** Copy to target PC. No Node, no npm, no dev tools needed.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| "Cannot create symbolic link" | Run `build.bat` as Admin, or enable Developer Mode in Windows |
| "file locked" | Close IBMS app, run `taskkill /F /IM IBMS.exe` |
| better-sqlite3 build fails | Run `npm run postinstall` or `npx electron-rebuild` |
| Large EXE size | Normal for Electron (~180–220 MB). Consider locale pruning. |
| AV blocks exe | Code sign, or submit to VirusTotal for whitelisting |

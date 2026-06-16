# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Sideloom is a multi-device collaborative dashboard system for Obsidian. It turns idle phones/tablets into second screens for Obsidian, displaying real-time todo lists, notes, and pomodoro timers.

**Architecture**: Plugin (data source) ↔ Core (WebSocket relay) ↔ Display (mobile/tablet view)

- **Plugin**: Obsidian plugin that reads/writes `.md` files in the vault (TypeScript, esbuild)
- **Core**: Node.js WebSocket relay service with zero business data storage (TypeScript, ws library)
- **Display**: React 19 PWA/APK for phones/tablets (TypeScript, Vite 6, React Router 7)

**Design Principles**:
1. Plugin is the only data source — all data lives in `.md` files in the Obsidian vault
2. Core stores no business data — only device tokens in `~/.sideloom/clients.json`
3. Minimal protocol — 10 WebSocket message types, 6 REST endpoints
4. Single-user local deployment — no database, no auth, no multi-tenancy

## Build & Development Commands

This is **not a monorepo**. Each package has its own `node_modules` and must be built independently.

### Core (Backend Relay Service)

```bash
cd core
npm install
npm run dev          # Development mode with watch (tsx watch src/index.ts), port 30001
npm run build        # Compile TypeScript to dist/
npm start            # Production mode (node dist/index.js)
npm run build:bin    # Build standalone binaries for Linux/Windows/macOS using Bun
```

Core starts on port 30001 (HTTP + WebSocket) and displays a 6-digit pairing code in the terminal. Runtime data stored in `~/.sideloom/` (device tokens, config).

### Plugin (Obsidian Integration)

```bash
cd plugin
npm install
npm run build        # TypeScript check + esbuild bundle → main.js

# Deploy to test vault
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
```

**Important**: Plugin has **no dev/watch mode**. The `npm run dev` command is a misnomer — it just runs a single esbuild build. After modifying plugin source, you must manually run `npm run build` and copy files to the vault.

Plugin source structure:
- `src/main.ts` — Plugin lifecycle, WebSocket connection, message handling
- `src/view.ts` — Dashboard UI rendering and user interactions
- `src/settings.ts` — Settings UI and configuration management
- `src/dashboard-data.ts` — Task data parsing and file I/O
- `src/dashboard-config.ts` — Quick access and knowledge base configuration
- `src/core-launcher.ts` — Spawn Core process (for managed mode on desktop)

### Display (Mobile/Tablet Frontend)

```bash
cd display
npm install
npm run dev          # Vite dev server, port 30002
npm run build        # TypeScript build + Vite production bundle → dist/
npm run preview      # Preview production build
```

**Important**: `display/dist/` is tracked in Git for HBuilderX APK packaging. After modifying Display source:
1. Run `npm run build`
2. Add with `git add -f display/dist/` (`.gitignore` normally excludes `dist/`)
3. Commit `dist/` changes in the same commit as source changes

Display source structure:
- `src/main.tsx` — App entry, routing (React Router HashRouter)
- `src/pages/PairingPage.tsx` — QR code scanning, manual pairing, network scan
- `src/pages/DashboardPage.tsx` — Main dashboard with todo/notes/clock/pomodoro
- `src/hooks/useWebSocket.ts` — Global WebSocket singleton (module-level instance)
- `src/utils/parse.ts` — Custom Markdown parser (no third-party library)
- `src/utils/qr-scanner.ts` — QR scanning with fallback to HBuilderX native APIs
- `src/utils/network-scan.ts` — LAN scanning for Core instances (current subnet only)
- `src/components/debug/` — Built-in debug console (long-press logo/status dot to open)

Vite config: `base: './'` ensures relative asset paths for APK's `file://` protocol.

## Key Architecture Concepts

### Operating Modes

Plugin has two modes (controlled by "Sync Mode" toggle in settings):

- **Local Mode (default)**: Todo list, quick actions, and notes work locally within Obsidian. All collaboration UI is hidden. No Core connection needed.
- **Sync Mode**: Enables multi-device sync, device management, push to Display, and QR pairing. Requires Core backend.

Mode switching is handled by `settings.syncMode`. When disabled, collaboration UI (`pushToCore()`, QR button, device list) is strictly hidden.

### Core Launch Strategies

In Sync mode, Core can be started two ways:

- **Manual**: User runs Core themselves via command line
- **Managed**: Plugin spawns Core as child process (desktop only, not mobile). Configured via:
  - `settings.coreLaunch.binaryPath` — Path to Core executable
  - `settings.coreLaunch.autoStart` — Launch Core automatically when plugin loads
  - `settings.coreLaunch.keepAlive` — Keep Core running when Obsidian exits

Managed mode implementation: `plugin/src/core-launcher.ts` uses `child_process` to spawn Core, then polls `GET /api/pairing-code` (10s timeout) until Core is healthy before connecting WebSocket.

### WebSocket Protocol

Core uses query parameter authentication: `ws://host:port/ws?token=<token>` (not headers).

**10 Message Types**:

| Type | Direction | Purpose |
|------|-----------|---------|
| `kanban:sync` | Plugin → Core | Plugin pushes todo markdown |
| `kanban:update` | Core → Display | Core forwards todos to Display |
| `kanban:ack` | Display → Core | Display acknowledges receipt |
| `kanban:task-update` | Display → Core → Plugin | Display completes task, syncs back to plugin |
| `note:sync` | Plugin → Core | Plugin pushes non-todo note markdown |
| `note:update` | Core → Display | Core forwards note to Display |
| `theme:update` | Plugin → Core → Display | Obsidian theme change with CSS variables |
| `device:online` | Core → Plugin | Device came online |
| `device:offline` | Core → Plugin | Device went offline |
| `sync:status` | Core → Plugin | Push status feedback (delivered/failed) |

**6 REST Endpoints**:

- `POST /api/clients/pair` — Display pairs with 6-digit code, gets token
- `GET /api/clients` — List paired devices + online status
- `DELETE /api/clients/:id` — Revoke device
- `POST /api/clients/cleanup` — Remove offline devices
- `GET /api/pairing-code` — Get current pairing code
- `POST /api/pairing-code/regenerate` — Manually refresh pairing code

### Task Storage Format

Tasks are stored as Markdown in vault `.md` files:

```markdown
- [ ] Task description | priority:high | due:2026-05-31
- [x] Completed task | priority:medium | due:2026-05-28 | completed:2026-05-28
  - [ ] Child subtask (two-level nesting supported)
  - [x] Completed child | completed:2026-05-30
```

File naming: `sideloom-tasks.md` (main list), `sideloom-tasks-工作.md` (sub-lists), `*-archive.md` (archived tasks).

**Archive behavior**: 
- 📦 button appears on completed tasks in plugin — click to archive immediately
- On load, auto-archives completed tasks older than 30 days (fallback mechanism)

**Related documents**: New tasks can associate with a document, creating a `[[path]]` short tag in the description. Clicking the tag in the plugin opens the document in Obsidian.

## Code Style Conventions

- Plugin: CommonJS (Obsidian requirement), esbuild bundle, target ES2020
- Core: CommonJS, Node.js 20+, minimal dependencies (only `ws` library)
- Display: ESNext modules, React 19 functional components, Vite 6 build, custom Markdown parser

### Display Specifics

- **Global WebSocket**: `src/hooks/useWebSocket.ts` exports module-level singleton, shared by all components
- **Custom Markdown**: `src/utils/parse.ts` — self-implemented parser (not marked/remark/etc.)
- **Relative paths**: Assets use `./` prefix for APK `file://` compatibility
- **QR URL format**: `displayUrl/#/?pair=1&core=<host>&code=<6digits>` (HashRouter)
- **QR scanning**: Prioritizes `qr-scanner` library (inline camera preview), fallbacks to HBuilderX native `plus.barcode` / `plus.camera` / manual input
- **Network scan**: Only scans current subnet (e.g., if phone is `192.168.10.123`, only scans `192.168.10.*`)
- **AbortSignal polyfill**: `network-scan.ts` polyfills `AbortSignal.any()` for older Android WebView

### Plugin Connection Strategy

- **Single auto-connect attempt** on plugin load (if Sync mode enabled + Core configured)
- **No automatic retry** — user must click "Connect Core" button manually
- Button behavior changes based on state:
  - Not connected: shows "Connect Core"
  - Connection failed: shows "Connection Failed · Retry"
  - Connected: shows "Scan QR Code" (pairing button)

Implementation in `plugin/src/main.ts` (`coreConnected`, `connectionFailed` state) and `plugin/src/view.ts` (`#sl-qr-btn` button).

## Development Workflow

1. **Start Core**: `cd core && npm run dev` (port 30001, shows pairing code)
2. **Build & Load Plugin**: 
   ```bash
   cd plugin && npm run build
   cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
   ```
   Open `test-vault/` in Obsidian, enable Sideloom plugin in settings.
3. **Start Display**: `cd display && npm run dev` (port 30002)
4. **Pair Device**: 
   - Open `http://<computer-ip>:30002` on phone
   - Click "Scan QR" and scan QR from Obsidian plugin panel, or
   - Manually enter Core address + 6-digit pairing code

**Testing Changes**:
- Core: Auto-reloads on save (tsx watch)
- Plugin: Must rebuild + copy to vault + reload Obsidian (Ctrl+R or restart)
- Display: Hot-reloads on save (Vite HMR)

## Common Pitfalls

1. **Plugin has no watch mode**: Despite `npm run dev` existing, it's a one-shot build. Always rebuild manually after changes.
2. **Display dist/ must be committed**: Required for APK packaging. Don't forget `git add -f display/dist/`.
3. **Pairing code expires**: Core regenerates pairing code every 30 minutes. Device tokens remain valid after Core restart.
4. **WebSocket authentication uses query params**: Not headers. Format: `ws://host:port/ws?token=<token>`
5. **Plugin auto-connect is one-shot**: No retry loop. User must manually reconnect if initial connection fails.
6. **Core stores no business data**: Only `~/.sideloom/clients.json` (device tokens). All todos live in vault `.md` files.
7. **Display only shows parent tasks**: Two-level subtask support exists in plugin, but Display currently renders as single-level list.

## Debug Tools

**Display Debug Console**: Long-press logo on pairing page or status dot on dashboard (3 seconds, vibration feedback) to open built-in debug panel.

Features:
- 5 tabs: All / Console / Network / WebSocket / Errors
- Error toast: Auto-popup on new errors (3s, max 3 stacked)
- Export: Copy full JSON logs to clipboard
- Persistent: Last 100 entries saved to localStorage, survives refresh
- Intercepts: `console.*`, `fetch`, WebSocket events, `window.onerror`, `unhandledrejection`

Design spec: `doc/specs/2026-06-02-debug-panel-design.md`

## Documentation Files

- `README.md` — Project overview and quick start (Chinese)
- `AGENTS.md` — Detailed architecture notes and development commands (Chinese)
- `doc/simplified-design.md` — Core design: models, protocol, storage (Chinese)
- `doc/usage.md` — Usage guide and troubleshooting (Chinese)
- `doc/core-architecture.md` — Core internal architecture
- `doc/implementation-roadmap.md` — Implementation roadmap
- `doc/plugin-development.md` — Plugin development log

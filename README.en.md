# Sideloom

Sideloom turns an idle phone or tablet into a second screen for Obsidian. It displays task lists, pushed notes, clocks, and a Pomodoro timer, with bidirectional task updates.

```text
Obsidian Plugin (.md read/write) -> WebSocket -> Core relay -> WebSocket -> Display
```

## Packages

| Package | Entry | Port | Module system |
|---------|-------|------|---------------|
| `core/` | `src/index.ts` -> `dist/index.js` | 30001 | CommonJS |
| `plugin/` | `src/main.ts` -> `main.js` | - | CommonJS for Obsidian |
| `display/` | `src/main.tsx` -> `dist/` | 30002 dev | ESNext |

Each package is installed and built independently. There is no monorepo tool.

## Quick Start

```bash
# Core
cd core
npm install
npm run dev

# Plugin
cd plugin
npm install
npm run build

# Display
cd display
npm install
npm run dev
```

For APK packaging, build `display/` and copy `display/dist/` into a HBuilderX 5+ App project.

## Display Notes

- QR pairing uses in-page `getUserMedia + jsQR` first.
- HBuilderX fallback order is `plus.barcode`, then `plus.camera`, then manual input.
- LAN scanning only probes the current phone subnet. For example, `192.168.10.123` scans `192.168.10.*`.
- A built-in debug panel is available by long-pressing the pairing logo or dashboard status dot for 3 seconds.

## Documentation

Main documentation lives in [`doc/`](./doc/README.md). Display troubleshooting notes live in [`docs/display-stability-issues.md`](./docs/display-stability-issues.md) and [`docs/qr-scanner-issue-analysis.md`](./docs/qr-scanner-issue-analysis.md).

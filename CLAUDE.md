# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Figma Dev Mode plugin ("Spacing Overlay") + local MCP companion. Plugin reads selected frames' auto-layout `itemSpacing`/`padding*`, renders annotated SVG overlay in UI iframe, pushes PNG+JSON to companion. Companion exposes the latest snapshot to Claude Code via MCP tools.

Read-only plugin (no setters, `editorType: ["dev"]`, capabilities `inspect` + `codegen`). Safe on locked files.

## Three-process architecture

Plugin-side (two contexts, connected by `postMessage`):
- `code.js` — Figma plugin sandbox. Walks `figma.currentPage.selection` recursively, collects auto-layout metadata + `exportAsync` PNG per root, posts `{type:'render', frames}` to UI. Listens on `selectionchange` and `figma.codegen.on('generate')`.
- `ui.html` — iframe UI. Renders PNG + SVG overlay (gap/padding bands with collision-resolved labels). Two entry points: Download PNG (stitch canvas, download) and `pushSnapshot` (300ms debounced POST to companion).

Companion-side:
- `companion/server.js` — published as npm `spacing-overlay-companion` (bin script, launched via `npx` from `.mcp.json`). Dual role:
  - MCP server over stdio (`@modelcontextprotocol/sdk`): tools `get_annotated_screenshot`, `get_spacing_json`, `list_snapshots`.
  - HTTP receiver on `127.0.0.1:3846`: `GET /health`, `POST /snapshot`.
- **Singleton pattern**: every Claude Code session spawns its own companion process. First to bind port 3846 wins; others log `EADDRINUSE` and run MCP only. All processes read the same snapshot file, so all sessions see the same data.
- **File-backed store**: `~/.spacing-overlay/latest.json` (current snapshot) + `history.json` (last 10). Snapshots persist across restarts.

Data flow: Figma selection → `code.js` postMessage → `ui.html` fetch POST → `server.js` write file → MCP tool reads file → Claude Code.

## Commands

No build, no lint, no tests. Plain JS, no bundler. Plugin files (`code.js`, `ui.html`, `manifest.json`) load directly from disk.

Load plugin in Figma Desktop:
- Plugins → Development → Import plugin from manifest → pick `manifest.json`.

Run companion standalone (debugging):
```
cd companion && node server.js
```
Override port: `SPACING_OVERLAY_PORT=xxxx`.

Companion auto-starts via `.mcp.json` (`npx -y spacing-overlay-companion`) when Claude Code opens this dir. Reinstall locally after `companion/server.js` changes: `cd companion && npm publish` (or `npm link` for iteration).

## Gotchas

- `manifest.json` `networkAccess.allowedDomains` must include the companion URL. Currently `http://localhost:3846`. Change both together.
- `exportAsync` can fail (org export policy) — UI falls back to a blank white box; labels still render.
- `figma.codegen.on` is wrapped in try/catch because it only exists when the Code tab is active.
- UI coordinates: `code.js` emits positions relative to each root's `absoluteBoundingBox`. UI multiplies by `SCALE = 2` to match the `@2x` PNG export.
- Snapshot payload is base64 PNG in JSON — big frames produce multi-MB POSTs. Keep `PUSH_DEBOUNCE` (300ms) so sliders don't spam.

#!/usr/bin/env node
// Spacing Overlay Companion — MCP server (stdio) + singleton HTTP receiver.
// First companion to start claims port 3846 and writes snapshots to disk.
// All companions (including later ones) read from the same file.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = parseInt(process.env.SPACING_OVERLAY_PORT || '3846', 10);
const STORE_DIR = path.join(os.homedir(), '.spacing-overlay');
const SNAPSHOT_FILE = path.join(STORE_DIR, 'latest.json');
const HISTORY_FILE = path.join(STORE_DIR, 'history.json');
const MAX_HISTORY = 10;

// --- File-based snapshot store ---

function ensureDir() {
  if (!fs.existsSync(STORE_DIR)) fs.mkdirSync(STORE_DIR, { recursive: true });
}

function readSnapshot() {
  try {
    return JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf-8'));
  } catch {
    return null;
  }
}

function readHistory() {
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function writeSnapshot(snapshot) {
  ensureDir();
  snapshot.timestamp = Date.now();
  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot));

  const history = readHistory();
  history.unshift({
    frameName: snapshot.frameName,
    frameCount: snapshot.frameCount,
    timestamp: snapshot.timestamp,
  });
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history));
}

// --- Singleton HTTP server (only first companion claims the port) ---

function tryStartHttp() {
  const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && req.url === '/snapshot') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const msg = JSON.parse(body);
          writeSnapshot({
            image: msg.image,
            spacing: msg.spacing,
            frameName: msg.frameName || 'unknown',
            frameCount: msg.frameCount || 1,
          });
          process.stderr.write(`[spacing-overlay] snapshot stored: ${msg.frameName}\n`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('not found');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      process.stderr.write(`[spacing-overlay] port ${PORT} taken — another companion has HTTP, skipping\n`);
    } else {
      process.stderr.write(`[spacing-overlay] http error: ${err.message}\n`);
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    process.stderr.write(`[spacing-overlay] HTTP server on http://127.0.0.1:${PORT}\n`);
  });
}

// --- MCP server (every companion runs this) ---

const mcp = new McpServer({
  name: 'spacing-overlay',
  version: '1.0.0',
});

mcp.tool(
  'get_annotated_screenshot',
  'Get the latest annotated spacing overlay screenshot from Figma. Returns a PNG image with gap/padding visualizations drawn on top of the design.',
  {},
  async () => {
    const snapshot = readSnapshot();
    if (!snapshot) {
      return {
        content: [{
          type: 'text',
          text: 'No snapshot available. Make sure:\n1. Figma is open with the Spacing Overlay plugin running\n2. A frame is selected in Figma\n3. The plugin is connected (check the green dot)',
        }],
      };
    }

    return {
      content: [
        { type: 'image', data: snapshot.image, mimeType: 'image/png' },
        {
          type: 'text',
          text: [
            `Frame: ${snapshot.frameName}`,
            `Frames: ${snapshot.frameCount}`,
            `Captured: ${new Date(snapshot.timestamp).toISOString()}`,
          ].join('\n'),
        },
      ],
    };
  }
);

mcp.tool(
  'get_spacing_json',
  'Get structured spacing data (gaps, paddings, positions) from the latest Figma selection. Returns JSON with all auto-layout containers, their gaps, paddings, and child positions.',
  {},
  async () => {
    const snapshot = readSnapshot();
    if (!snapshot) {
      return {
        content: [{ type: 'text', text: 'No snapshot available. Select a frame in Figma with the plugin open.' }],
      };
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(snapshot.spacing, null, 2),
      }],
    };
  }
);

mcp.tool(
  'list_snapshots',
  'List recent spacing overlay snapshots with timestamps and frame names.',
  {},
  async () => {
    const history = readHistory();
    if (history.length === 0) {
      return { content: [{ type: 'text', text: 'No snapshots in history.' }] };
    }

    const list = history.map((s, i) => ({
      index: i,
      frameName: s.frameName,
      frameCount: s.frameCount,
      timestamp: new Date(s.timestamp).toISOString(),
    }));

    return {
      content: [{ type: 'text', text: JSON.stringify(list, null, 2) }],
    };
  }
);

// --- Start ---

ensureDir();
tryStartHttp();

const transport = new StdioServerTransport();
await mcp.connect(transport);

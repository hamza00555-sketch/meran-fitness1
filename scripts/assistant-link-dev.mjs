#!/usr/bin/env node
// ── «ربط المساعد» on this machine only ────────────────────────
//
//   node scripts/assistant-link-dev.mjs [--port 5331] [--dist dist]
//
// Serves the built app (dist/) and the link's server routes on one
// origin, with the store in an in-process Postgres that lives and dies
// with this process. For trying the link end to end with made-up data:
// nothing is created on any account and nothing leaves the machine.
//
// MERAN_LINK_EXTRA_REDIRECTS (comma-separated) adds allowed OAuth
// redirect URIs, so a local stand-in for the assistant can finish the flow.

import http from 'node:http'
import path from 'node:path'
import { readFile, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createLinkServer, routeOf } from '../server/assistant-link/core.js'
import { nodeHandler } from '../server/assistant-link/node.js'
import { localStore } from './assistant-link-pglite.mjs'

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : def
}
const PORT = Number(arg('port', process.env.PORT || 5331))
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)), arg('dist', 'dist'))
const ORIGIN = `http://127.0.0.1:${PORT}`

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
  '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg',
}

export async function startDevServer({ port = PORT, origin = `http://127.0.0.1:${port}`, root = ROOT, extraRedirects = [] } = {}) {
  const store = await localStore()
  const link = createLinkServer({ origin, rpc: store.rpc, extraRedirects })
  const api = nodeHandler(link)

  async function file(p) {
    try { const s = await stat(p); return s.isFile() ? p : null } catch { return null }
  }
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, origin)
    if (routeOf(url.pathname)) return api(req, res)
    const rel = decodeURIComponent(url.pathname)
    const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '')
    let hit = await file(path.join(root, safe)) || await file(path.join(root, safe, 'index.html'))
    // The app's own fallbacks, as vercel.json has them.
    if (!hit && !path.extname(safe)) hit = await file(path.join(root, safe.startsWith('/classic/') ? 'classic/index.html' : 'index.html'))
    if (!hit) { res.statusCode = 404; return res.end('not found') }
    res.setHeader('Content-Type', TYPES[path.extname(hit)] || 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-store')
    res.end(await readFile(hit))
  })
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok))
  return { origin, store, link, close: async () => { await new Promise((ok) => server.close(ok)); await store.close() } }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const extra = (process.env.MERAN_LINK_EXTRA_REDIRECTS || '').split(',').map(s => s.trim()).filter(Boolean)
  const s = await startDevServer({ extraRedirects: extra })
  console.log(`مران + ربط المساعد (محلي، بيانات وهمية): ${s.origin}`)
  console.log(`MCP: ${s.link.mcpUrl}`)
}

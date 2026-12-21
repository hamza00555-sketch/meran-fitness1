// ── core.js behind a Node request/response ─────────────────────
// Used by the Vercel function (api/assistant.js) and by the local dev
// server (scripts/assistant-link-dev.mjs), so both parse a request the
// same way.

import { routeOf } from './core.js'

const MAX_BODY = 1024 * 1024

function parse(raw, type) {
  if (!raw) return {}
  if (/application\/x-www-form-urlencoded/i.test(type)) return Object.fromEntries(new URLSearchParams(raw))
  try { return JSON.parse(raw) } catch { return undefined }
}

async function readBody(req) {
  const type = req.headers['content-type'] || ''
  // Vercel's helper may have parsed it already (JSON and forms).
  let ready
  try { ready = req.body } catch { return undefined }
  if (ready !== undefined && ready !== null) {
    if (Buffer.isBuffer(ready)) return parse(ready.toString('utf8'), type)
    if (typeof ready === 'string') return parse(ready, type)
    return ready
  }
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > MAX_BODY) return undefined
    chunks.push(c)
  }
  return parse(Buffer.concat(chunks).toString('utf8'), type)
}

/** (req, res) for a link server made by createLinkServer / unconfigured. */
export function nodeHandler(server) {
  return async function handler(req, res) {
    const url = new URL(req.url, 'http://local')
    const route = url.searchParams.get('r') || routeOf(url.pathname)
    url.searchParams.delete('r')
    const headers = {}
    for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v[0] : v
    const body = req.method === 'GET' || req.method === 'HEAD' ? null : await readBody(req)
    const out = await server.handle({ method: req.method, route, query: Object.fromEntries(url.searchParams), headers, body })
    res.statusCode = out.status
    for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v)
    res.end(out.body || '')
  }
}

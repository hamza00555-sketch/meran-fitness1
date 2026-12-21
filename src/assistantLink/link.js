// ── «ربط المساعد» on the phone ────────────────────────────────
// Hamza links an assistant himself (الإعدادات › الخصوصية › ربط المساعد);
// from then on a copy of his saved sessions — the shared shape only
// (project.js) — is kept up to date on Meran's private server, where the
// linked assistant may read it. Nothing here runs until he starts a link,
// and nothing here ever writes to his log: the sync is one way, phone →
// server.
//
//   the link    { id, key, since, createdAt, synced, lastSyncAt, count, mcpUrl }
//               under LINK_KEY, per user. `key` is this phone's secret for
//               the link; the server keeps only its hash.
//   owner       this device's claim on the server, under OWNER_KEY.
//   revokes     [{ id, key }] under REVOKES_KEY, for the whole device: a
//               link he ended that the server has not confirmed yet (no
//               network). Ending a link stops the sync at once and is
//               retried until the server says it is gone — it survives a
//               reload, a user switch and a data wipe.
// Both are keys of the new design's own; the old design never reads them.

import { ls } from '../utils.js'
import { todayKey } from '../day.js'
import { LINK_API } from './config.js'
import { planSync } from './project.js'

export const LINK_KEY = 'meran_assistant_link'
export const REVOKES_KEY = 'meran_assistant_revokes'
// This device's claim on the link's server: the first phone to start a
// link owns it, and the server lets no other start one (schema.sql). For
// the device, and kept through a data wipe — losing it would lock him out.
export const OWNER_KEY = 'meran_assistant_owner'
const BATCH = 50
const HOUR = 3600000
// The server drops a link whose phone has been silent for ninety days
// (schema.sql: a lost phone must not leave a copy behind for good). A
// phone still in use says so once a day, at start.
const HELLO_EVERY = 20 * HOUR

// ── a tiny store, so the page redraws when the link changes ──
const listeners = new Set()
let version = 0
export const subscribe = (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } }
export const getVersion = () => version
const bump = () => { version++; for (const cb of listeners) cb() }

export const readLink = () => {
  const l = ls.get(LINK_KEY, null)
  return l && typeof l === 'object' && l.id && l.key ? l : null
}
const writeLink = (l) => { if (l) ls.set(LINK_KEY, l); else ls.remove(LINK_KEY); bump() }
export const readRevokes = () => {
  const q = ls.get(REVOKES_KEY, [])
  return Array.isArray(q) ? q.filter(x => x && x.id && x.key) : []
}
const writeRevokes = (q) => { if (q.length) ls.set(REVOKES_KEY, q); else ls.remove(REVOKES_KEY); bump() }

const secret = (bytes) => {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  let s = ''
  for (const x of a) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** POST to the link's server. Never throws: { ok, status, …body }. */
async function post(route, body) {
  try {
    const res = await fetch(`${LINK_API}/${route}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
    })
    const out = await res.json().catch(() => ({}))
    return { ...out, ok: res.ok && out.ok !== false, status: res.status }
  } catch {
    return { ok: false, status: 0, error: 'offline' }
  }
}

/** Is the server set up for links? true · false (it says it is not) · null (no answer: offline). */
export async function linkAvailable() {
  try {
    const res = await fetch(`${LINK_API}/health`, { cache: 'no-store' })
    return res.ok ? true : res.status === 503 || res.status === 404 ? false : null
  } catch { return null }
}

// The server itself said this link is not there (ended elsewhere, expired,
// or its store was reset). Only its own words count: a bare 403 from
// something in between must not make the phone forget a live link.
const lost = (r) => r.error === 'gone' || r.error === 'denied'

// ── the sync: one way, phone → server ──
let latest = null       // { sessions, mapping } as App last had them
let timer = 0
let running = false
let again = false

/** App calls this whenever the saved sessions change. Does nothing without a link. */
export function noteSessions(sessions, mapping) {
  latest = { sessions, mapping }
  if (!readLink()) return
  clearTimeout(timer)
  timer = setTimeout(() => { syncNow() }, 1500)
}

/** Brings the server's copy up to date. Resolves to how it went. */
export async function syncNow() {
  const link = readLink()
  if (!link || !latest) return { ok: false, error: 'idle' }
  if (running) { again = true; return { ok: true, queued: true } }
  running = true
  let result = { ok: true }
  try {
    const { upsert, remove, marks } = planSync({ sessions: latest.sessions, mapping: latest.mapping, since: link.since, synced: link.synced || {} })
    const synced = { ...(link.synced || {}) }
    const rounds = Math.max(1, Math.ceil(upsert.length / BATCH))
    for (let i = 0; i < rounds && (upsert.length || remove.length); i++) {
      const batch = upsert.slice(i * BATCH, (i + 1) * BATCH)
      const gone = i === 0 ? remove : []
      const r = await post('link/sync', { link_id: link.id, device_key: link.key, upsert: batch, remove: gone })
      // Ended meanwhile (or switched to another link): this run's answer is not for it.
      if (readLink()?.id !== link.id) return { ok: false, error: 'ended' }
      if (!r.ok) {
        // The server no longer has this link (ended elsewhere, or its
        // store was reset): nothing is shared any more, so say so.
        if (lost(r)) writeLink(null)
        else writeLink({ ...readLink(), lastError: r.error || 'failed', lastErrorAt: Date.now() })
        return (result = { ok: false, error: r.error || 'failed' })
      }
      for (const p of batch) synced[p.id] = marks[p.id]
      for (const id of gone) delete synced[id]
      writeLink({ ...readLink(), synced, count: r.count, lastSyncAt: Date.now(), lastError: null })
    }
  } finally {
    running = false
    if (again) { again = false; syncNow() }
  }
  return result
}

// ── what the page does ──

/**
 * Begins a link. `history`: share the sessions already saved too
 * (false: only the ones saved from today on).
 */
export async function startLink({ history = false } = {}) {
  if (readLink()) return { ok: true }
  // Kept before it is sent: a claim the server took but whose answer was
  // lost must still be this phone's.
  let owner = ls.get(OWNER_KEY, null)
  if (typeof owner !== 'string' || owner.length < 32) { owner = secret(32); ls.set(OWNER_KEY, owner) }
  const link = { id: `ml_${secret(18)}`, key: secret(32), since: history ? null : todayKey(), createdAt: Date.now(), synced: {} }
  const r = await post('link/start', { link_id: link.id, device_key: link.key, owner_key: owner, since: link.since })
  if (!r.ok) return { ok: false, error: r.status === 503 ? 'not_configured' : r.error || 'failed' }
  writeLink({ ...link, mcpUrl: r.mcp_url || `${location.origin}/mcp` })
  syncNow()
  return { ok: true }
}

/** A fresh one-time pairing code to type on the assistant's consent page. */
export async function newPairCode() {
  const link = readLink()
  if (!link) return { ok: false, error: 'idle' }
  const r = await post('link/pair', { link_id: link.id, device_key: link.key })
  return r.ok ? { ok: true, code: r.code, expiresAt: Date.parse(r.expires_at) || Date.now() + 600000 } : { ok: false, error: r.error || 'failed' }
}

/** What the server holds for the link: sessions kept, assistants linked, last read. */
export async function linkStatus() {
  const link = readLink()
  if (!link) return { ok: false, error: 'idle' }
  const r = await post('link/status', { link_id: link.id, device_key: link.key })
  if (readLink()?.id !== link.id) return r
  if (!r.ok && lost(r)) writeLink(null)
  else if (r.ok && Date.now() - (link.seenAt || 0) > HOUR) ls.set(LINK_KEY, { ...readLink(), seenAt: Date.now() })
  return r
}

/**
 * Ends the link. The sync stops and the link leaves this phone at once;
 * the server is told to drop its copy and every grant — now, or as soon
 * as there is a network (flushRevokes).
 */
export async function endLink() {
  const link = readLink()
  if (!link) return { ok: true, done: true }
  clearTimeout(timer)
  writeRevokes([...readRevokes().filter(x => x.id !== link.id), { id: link.id, key: link.key }])
  writeLink(null)
  const left = await flushRevokes()
  return { ok: true, done: !left.some(x => x.id === link.id) }
}

/** Tells the server about every ended link it has not confirmed. Returns the ones still waiting. */
export async function flushRevokes() {
  let queue = readRevokes()
  for (const x of queue) {
    const r = await post('link/revoke', { link_id: x.id, device_key: x.key })
    // Gone on the server, never there, or not ours to end: nothing more to do.
    if (r.ok || lost(r)) {
      queue = readRevokes().filter(y => y.id !== x.id)
      writeRevokes(queue)
    }
  }
  return readRevokes()
}

/**
 * Before a user's data is wiped from this phone (Settings › امسح كل
 * البيانات, or deleting a user): their link is queued to end, so no copy
 * is left on the server with nobody able to end it.
 * @param {string} [userId]  another user's id; omitted: the active user
 */
export function queueRevokeBeforeWipe(userId) {
  let link = null
  try {
    if (userId == null) link = readLink()
    else {
      const raw = localStorage.getItem(userId === 'default' ? LINK_KEY : `u:${userId}:${LINK_KEY}`)
      link = raw ? JSON.parse(raw) : null
    }
  } catch { link = null }
  if (!link?.id || !link?.key) return false
  writeRevokes([...readRevokes().filter(x => x.id !== link.id), { id: link.id, key: link.key }])
  if (userId == null) writeLink(null)
  return true
}

/** Once at start, and when the network comes back. */
export function startLinkRuntime() {
  const wake = () => {
    flushRevokes()
    const link = readLink()
    if (!link) return
    if (latest) syncNow()
    if (Date.now() - (link.seenAt || link.createdAt || 0) > HELLO_EVERY) linkStatus()
  }
  wake()
  window.addEventListener('online', wake)
  return () => window.removeEventListener('online', wake)
}

export const __resetForTests = () => { latest = null; clearTimeout(timer); running = false; again = false; listeners.clear(); version = 0 }

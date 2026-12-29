// ── «ربط المساعد» on the phone ────────────────────────────────
// Hamza links an assistant himself (الإعدادات › الخصوصية › ربط المساعد);
// from then on a copy of his saved sessions — the shared shape only
// (project.js) — is kept up to date on Meran's private server, where the
// linked assistant may read it; and with it his plan as the app works it
// out, today and the days ahead (plan.js; since 22 Dec 2026, at his
// request). Nothing here runs until he starts a link, and nothing here
// ever writes to his log or his plan: the sync is one way, phone → server.
//
//   the link    { id, key, since, createdAt, synced, lastSyncAt, count, mcpUrl, planMark, active }
//               under LINK_KEY, per user. `key` is this phone's secret for
//               the link; the server keeps only its hash. `planMark` says
//               which plan the server already holds, so an unchanged one
//               is not sent again. `active` is the running session as the
//               link last knew it — { id, startedAt, status, endedAt?, sent }
//               — so its start is reported once and its end once, across a
//               reload and across a stretch with no network (28 Dec 2026,
//               at his request: «بدأ التمرين»). `reqDone` and `reqLater`
//               are about what the assistant asked to change (below):
//               the requests he has answered whose answer the server has
//               not confirmed yet, and the ones he put off.
//
// What the assistant asks to change (29 Dec 2026: «ابا دوت يقدر يتحكم
// بالتطبيق», «كله بموافقتي») comes the other way, and only as a request:
// the phone fetches the requests waiting for him (pullRequests), the app
// shows each one and — on «وافق» — applies it with its own handlers, and
// the phone says how it ended (settleRequest). Nothing an assistant sends
// is ever applied by this file: it carries requests and answers.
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
import { planSync, mark } from './project.js'
import { planSnapshot } from './plan.js'
import { activeReport, sessionKey, startedAt } from './active.js'
import { applyPrep, PREP_KEY } from './requests.js'
import { cleanRequest } from '../../server/assistant-link/shape.js'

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
let latestPlan = null   // what the plan is worked out from, as App last had it (plan.js planSnapshot)
let latestActive = null // { active, sessions, mapping, repTarget }: the running session (or none), as App last had it
let timer = 0
let quickTimer = 0
let retryTimer = 0
let retries = 0
// A start the server did not take (no network, or it hiccupped) is offered
// again: soon, then less often — and whenever the network or the app comes back.
const RETRY_MS = [4000, 15000, 45000, 120000]
const RETRY_MAX = 12
const ACTIVE_DELAY = 250   // a start is said at once, not after the usual pause
let running = false
let again = false

/** App calls this whenever the saved sessions change. Does nothing without a link. */
export function noteSessions(sessions, mapping) {
  latest = { sessions, mapping }
  soon()
}

/** App calls this whenever what the plan is worked out from changes — or the day turns. Does nothing without a link. */
export function notePlan(inputs) {
  latestPlan = inputs || null
  soon()
}

function soon() {
  if (!readLink()) return
  clearTimeout(timer)
  timer = setTimeout(() => { syncNow() }, 1500)
}

// ── «بدأ التمرين»: a session's start and its end, once each ──

/**
 * App calls this when a session starts or ends, and when the app opens.
 * Does nothing without a link, and never holds anything up: the session
 * starts on the phone whether or not this reaches the server.
 */
export function noteActive(inputs) {
  const was = sessionKey(latestActive?.active)
  latestActive = inputs || null
  // A session began or ended: the watch for requests keeps its pace (closer while he trains).
  if (was !== sessionKey(latestActive?.active) && reqs.at) watchRequests()
  if (!settleActive()) return
  // On a timer of its own: the pause that gathers a burst of edits must not hold a start back.
  clearTimeout(quickTimer)
  quickTimer = setTimeout(() => { syncNow() }, ACTIVE_DELAY)
}

const sentKey = (st) => `${st.id}:${st.status}`

/**
 * Brings what the link knows of the running session in line with the
 * app: a session it has not seen is a start; the one it knew, gone, is an
 * end — saved (finished) or not (cancelled). True when the server has yet
 * to be told.
 */
function settleActive() {
  const link = readLink()
  if (!link || !latestActive) return false
  const st = link.active && link.active.id ? link.active : null
  const id = sessionKey(latestActive.active)
  let next = st
  if (id) {
    if (!st || st.id !== id || st.status !== 'active') next = { id, startedAt: startedAt(latestActive.active), status: 'active' }
  } else if (st && st.status === 'active') {
    const saved = (latestActive.sessions || []).find(s => sessionKey(s) === st.id)
    // A saved session says how long it ran; one that was dropped ended when it was seen gone.
    const ran = saved && Number(saved.duration) > 0 ? Date.parse(st.startedAt) + Number(saved.duration) * 60000 : NaN
    next = { ...st, status: saved ? 'finished' : 'cancelled', endedAt: new Date(Number.isFinite(ran) && ran <= Date.now() ? ran : Date.now()).toISOString() }
  }
  if (next !== st) writeLink({ ...link, active: next })
  return !!next && next.sent !== sentKey(next)
}

/** What to tell the server of the running session, with the key it is remembered by — or null when it has been told. */
function activeToSend(link) {
  const st = link.active
  if (!st || !st.id || st.sent === sentKey(st)) return null
  const session = st.status === 'active' && sessionKey(latestActive?.active) === st.id ? latestActive.active : null
  const data = activeReport({ ...st, session, mapping: latestActive?.mapping, repTarget: latestActive?.repTarget })
  return data ? { data, key: sentKey(st) } : null
}

function retryLater() {
  clearTimeout(retryTimer)
  if (retries >= RETRY_MAX) return
  retryTimer = setTimeout(() => { syncNow() }, RETRY_MS[Math.min(retries, RETRY_MS.length - 1)])
  retryTimer?.unref?.()
  retries += 1
}

/** The plan to send, with its mark — or null (none known, or it could not be worked out: the sessions still go). */
function planToSend() {
  if (!latestPlan) return null
  try {
    const data = planSnapshot(latestPlan)
    return data ? { data, mark: mark(JSON.stringify(data)) } : null
  } catch {
    return null
  }
}

// ── what the assistant asked to change ──────────────────────
// { enabled, pending: [{ id, data, from, created_at, expires_at }], recent, at }
// `enabled`: some assistant on this link may file requests. Without one
// the phone looks only when the app opens; with one, every little while
// as long as the app is in front of him (more often during a session,
// which is when «أوزان اليوم» arrives).
let reqs = { enabled: false, pending: [], recent: [], at: 0 }
let reqOpen = null      // the request the link page asked to show
let pollTimer = 0
const POLL_MS = 25000
const POLL_SESSION_MS = 10000
const POLL_IDLE_MS = 5 * 60000   // no assistant may ask yet: a glance now and then, to notice when one may

/** The requests as the server last gave them. */
export const getRequests = () => reqs
/** Those still waiting for him — without the ones he has already answered here. */
export function pendingRequests() {
  const done = readLink()?.reqDone || {}
  return reqs.pending.filter(r => !done[r.id])
}
export const laterIds = () => readLink()?.reqLater || []
export const getOpenRequest = () => reqOpen
/** The link page asks for a request to be shown (or, with nothing, for none). */
export const openRequest = (id = null) => { reqOpen = id; bump() }

/** «بعدين»: it stays waiting, and is not put in front of him again by itself. */
export function laterRequest(id) {
  const link = readLink()
  if (!link || !id) return
  if (!(link.reqLater || []).includes(id)) writeLink({ ...link, reqLater: [...(link.reqLater || []), id].slice(-40) })
  if (reqOpen === id) openRequest(null)
}

/** Fetches what is waiting for him. Resolves to how it went. */
export async function pullRequests() {
  const link = readLink()
  if (!link) { reqs = { enabled: false, pending: [], recent: [], at: 0 }; return { ok: false, error: 'idle' } }
  const r = await post('link/requests', { link_id: link.id, device_key: link.key })
  if (readLink()?.id !== link.id) return { ok: false, error: 'ended' }
  if (!r.ok) {
    if (lost(r)) writeLink(null)
    return { ok: false, error: r.error || 'failed' }
  }
  const pending = (Array.isArray(r.pending) ? r.pending : [])
    .filter(x => x && typeof x.id === 'string' && cleanRequest(x.data))
    .map(x => ({ id: x.id, data: cleanRequest(x.data), from: typeof x.from === 'string' ? x.from.slice(0, 80) : '', created_at: x.created_at, expires_at: x.expires_at }))
  reqs = { enabled: r.enabled === true, pending, recent: Array.isArray(r.recent) ? r.recent : [], at: Date.now() }
  // What is no longer waiting on the server needs no memory here.
  const live = new Set(pending.map(x => x.id))
  const now = readLink()
  const done = Object.fromEntries(Object.entries(now.reqDone || {}).filter(([id]) => live.has(id)))
  const later = (now.reqLater || []).filter(id => live.has(id))
  if (Object.keys(done).length !== Object.keys(now.reqDone || {}).length || later.length !== (now.reqLater || []).length) {
    writeLink({ ...now, reqDone: done, reqLater: later })
  } else bump()
  if (reqOpen && !live.has(reqOpen)) reqOpen = null
  flushSettled()
  return { ok: true }
}

/**
 * How a request ended, said to the server: 'applied' (he approved it and
 * the app applied it), 'rejected' (he refused it) or 'failed' (it could
 * not be applied as asked — `reason`, in a few words for the assistant).
 * Remembered first, so a request he answered with no network is never put
 * in front of him — or applied — a second time; then sent until the
 * server has it.
 */
export async function settleRequest(id, status, reason = null) {
  const link = readLink()
  if (!link || !id) return { ok: false, error: 'idle' }
  writeLink({
    ...link,
    reqDone: { ...(link.reqDone || {}), [id]: { status, ...(reason ? { reason: String(reason).slice(0, 200) } : null), at: Date.now() } },
    reqLater: (link.reqLater || []).filter(x => x !== id),
  })
  if (reqOpen === id) reqOpen = null
  bump()
  return flushSettled()
}

let flushing = false
async function flushSettled() {
  if (flushing) return { ok: true, queued: true }
  flushing = true
  try {
    for (const [id, a] of Object.entries(readLink()?.reqDone || {})) {
      const link = readLink()
      if (!link) break
      if (a.told) continue
      const r = await post('link/requests/settle', { link_id: link.id, device_key: link.key, id, status: a.status, ...(a.reason ? { result: { reason: a.reason } } : null) })
      if (readLink()?.id !== link.id) break
      // Told, or no longer waiting there (answered, taken back, lapsed): either way there is nothing more to say.
      if (r.ok || r.error === 'gone') {
        const now = readLink()
        writeLink({ ...now, reqDone: { ...(now.reqDone || {}), [id]: { ...a, told: true } } })
        reqs = { ...reqs, pending: reqs.pending.filter(x => x.id !== id) }
        bump()
      } else if (lost(r)) { writeLink(null); break }
    }
  } finally { flushing = false }
  return { ok: true }
}

/** Looks again in a while, as long as the app is in front of him: often when an assistant may ask, seldom when none may yet. */
function watchRequests() {
  clearTimeout(pollTimer)
  if (!readLink()) return
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
  const every = !reqs.enabled ? POLL_IDLE_MS : sessionKey(latestActive?.active) ? POLL_SESSION_MS : POLL_MS
  pollTimer = setTimeout(async () => { await pullRequests(); watchRequests() }, every)
  pollTimer?.unref?.()
}
/** Looks now, and keeps looking. The link page calls it while it is open, so a newly allowed assistant is noticed at once. */
export const lookForRequests = () => pullRequests().then(watchRequests, () => {})

/**
 * An approved «أوزان اليوم» that is waiting for today's session, written
 * on a session's exercises as it starts (App.startPlannedWorkout). The
 * exercises as they are when there is none for today.
 */
export function prepFor(exercises, { mapping = {}, today = todayKey() } = {}) {
  try {
    const prep = ls.get(PREP_KEY, null)
    if (!prep || prep.date !== today || !Array.isArray(prep.items)) { if (prep && prep.date !== today) ls.remove(PREP_KEY); return exercises }
    return applyPrep(exercises, prep.items, { mapping }).exercises
  } catch { return exercises }
}
/** Keeps an approved «أوزان اليوم» for the session he starts today. */
export const keepPrep = (date, items) => { ls.set(PREP_KEY, { date, items }) }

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
    // The plan rides on the first request, and only when it is not the one the server holds.
    const plan = planToSend()
    const planDue = !!plan && plan.mark !== link.planMark
    // And the running session: its start, or its end, when the server has not been told.
    const act = activeToSend(link)
    const rounds = Math.max(1, Math.ceil(upsert.length / BATCH))
    for (let i = 0; i < rounds && (upsert.length || remove.length || planDue || act); i++) {
      const batch = upsert.slice(i * BATCH, (i + 1) * BATCH)
      const gone = i === 0 ? remove : []
      const withPlan = i === 0 && planDue
      const withActive = i === 0 && !!act
      const r = await post('link/sync', {
        link_id: link.id, device_key: link.key, upsert: batch, remove: gone,
        ...(withPlan ? { plan: plan.data } : null), ...(withActive ? { active: act.data } : null),
      })
      // Ended meanwhile (or switched to another link): this run's answer is not for it.
      if (readLink()?.id !== link.id) return { ok: false, error: 'ended' }
      if (!r.ok) {
        // The server no longer has this link (ended elsewhere, or its
        // store was reset): nothing is shared any more, so say so.
        if (lost(r)) writeLink(null)
        else {
          writeLink({ ...readLink(), lastError: r.error || 'failed', lastErrorAt: Date.now() })
          if (act) retryLater()
        }
        return (result = { ok: false, error: r.error || 'failed' })
      }
      for (const p of batch) synced[p.id] = marks[p.id]
      for (const id of gone) delete synced[id]
      // `plan: true` is the server saying it kept it (one that does not know plans yet says nothing, and it is offered again).
      // `active: true` the same for the session — remembered only if it is still the one the phone knows.
      const now = readLink()
      const told = withActive && r.active === true && now.active?.id === act.data.id
      writeLink({
        ...now, synced, count: r.count, lastSyncAt: Date.now(), lastError: null,
        ...(withPlan && r.plan === true ? { planMark: plan.mark } : null),
        ...(told ? { active: { ...now.active, sent: act.key } } : null),
      })
      if (withActive) { clearTimeout(retryTimer); if (r.active === true) retries = 0 }
    }
    // It ended (or another started) while this was on its way: say that next.
    // (What was just offered and not taken waits for the next sync — no loop.)
    settleActive()
    const owed = readLink()?.active
    if (owed && owed.sent !== sentKey(owed) && sentKey(owed) !== act?.key) again = true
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
  settleActive()   // a session already running when he links is one the assistant may see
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
  clearTimeout(quickTimer)
  clearTimeout(retryTimer)
  clearTimeout(pollTimer)
  retries = 0
  reqs = { enabled: false, pending: [], recent: [], at: 0 }
  reqOpen = null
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
    settleActive()
    retries = 0
    if (latest) syncNow()
    if (Date.now() - (link.seenAt || link.createdAt || 0) > HELLO_EVERY) linkStatus()
  }
  // Back in front of him (he returns to the app between sets): what is still owed goes then too.
  const seen = () => {
    if (typeof document === 'undefined' || !readLink()) return
    if (document.visibilityState !== 'visible') { clearTimeout(pollTimer); return }
    settleActive(); retries = 0
    if (latest) syncNow()
    lookForRequests()
  }
  wake()
  lookForRequests()
  const online = () => { wake(); lookForRequests() }
  window.addEventListener('online', online)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', seen)
  return () => {
    clearTimeout(pollTimer)
    window.removeEventListener('online', online)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', seen)
  }
}

export const __resetForTests = () => { latest = null; latestPlan = null; latestActive = null; clearTimeout(retryTimer); clearTimeout(quickTimer); clearTimeout(pollTimer); retries = 0; reqs = { enabled: false, pending: [], recent: [], at: 0 }; reqOpen = null; flushing = false; clearTimeout(timer); running = false; again = false; listeners.clear(); version = 0 }

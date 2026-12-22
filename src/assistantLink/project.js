// ── A saved session, as an assistant may see it ───────────────
// The phone's side of «شارك فقط تاريخ الحصة، أسماء التمارين، الأوزان
// ووحداتها، الجولات والعدات»: a session goes through the shared shape
// (server/assistant-link/shape.js) before it leaves the phone, so its
// title, duration, notes, deload stamp and everything else stay behind.
// Pure: no storage, no network.

import { cleanWorkout } from '../../server/assistant-link/shape.js'
import { dayKey } from '../day.js'
import { normalizeSession } from '../sets.js'
import { arabicName } from '../exerciseMedia.js'

/**
 * @returns {{ id: string, day: string, seq: number, data: object } | null}
 *   `id` names the session for later edits and deletes, `seq` orders a
 *   day's sessions; neither is shown to an assistant.
 */
export function projectSession(session, mapping = {}) {
  if (!session?.date || session.id == null) return null
  // The session as it happened (src/sets.js): the sets he did, not the
  // planner's suggestions for an exercise he skipped.
  const done = normalizeSession(session)
  if (!done) return null
  const day = dayKey(session.date)
  const data = cleanWorkout({
    date: day,
    exercises: done.exercises.map(ex => ({
      name: ex?.name,
      name_ar: ex?.name ? arabicName(ex.name, mapping) : undefined,
      sets: (ex?.sets || []).map(s => ({ weight: s.weight, reps: s.reps, reps_unit: ex.unit })),
    })),
  })
  if (!data) return null
  const seq = Number.isSafeInteger(session.id) && session.id >= 0 ? session.id : Math.max(0, Date.parse(session.date) || 0)
  return { id: String(session.id).slice(0, 64), day, seq, data }
}

// Two small hashes side by side: enough to tell «this session changed».
export function mark(text) {
  let a = 0x811c9dc5, b = 5381
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = (Math.imul(b, 33) + c) | 0
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

/**
 * What to send so the server's copy matches the phone: the sessions that
 * are new or changed since `synced`, and the ones that are gone.
 * @param {object} o
 * @param {object[]} o.sessions   the phone's saved sessions
 * @param {string|null} o.since   first day shared (null: all of them)
 * @param {Record<string,string>} o.synced  what the server already holds: session id → mark
 * @returns {{ upsert: object[], remove: string[], marks: Record<string,string> }}
 */
export function planSync({ sessions = [], mapping = {}, since = null, synced = {} }) {
  const marks = {}
  const upsert = []
  for (const s of sessions || []) {
    const p = projectSession(s, mapping)
    if (!p || (since && p.day < since) || p.id in marks) continue
    marks[p.id] = mark(JSON.stringify([p.day, p.seq, p.data]))
    if (synced[p.id] !== marks[p.id]) upsert.push(p)
  }
  const remove = Object.keys(synced || {}).filter(id => !(id in marks))
  return { upsert, remove, marks }
}

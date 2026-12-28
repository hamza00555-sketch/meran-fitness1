// ── «بدأ التمرين»: the session he has just started, as an assistant may see it ──
//
// Hamza (28 Dec): when he presses «ابدأ التمرين» his linked assistant
// should be able to see that he has started, so it can give him the
// day's workout. The running session lives on the phone (hf_active) and
// was never sent anywhere; from here on the link reports two moments of
// it, and only those (link.js): that it started, and that it ended.
//
// What it says of a session that started is the session as it started,
// in the plan's shared shape — the plan day's name and kind, its muscles,
// its exercises with their sets and target reps. Not the weights the app
// suggests, not the sets as he ticks them, not the deload, not a title of
// his own. Once it ends, what he did is a saved workout like any other,
// and goes the way those always went.
//
// Reads the session; changes nothing of it and stores nothing.
// Pure: no storage, no network.

import { cleanActive, ACTIVE_VERSION } from '../../server/assistant-link/shape.js'
import { effectiveRepTarget } from '../progression.js'
import { arabicName } from '../exerciseMedia.js'
import { dayWord } from '../components/home/dayParts.js'

const UNITS = { sec: 'seconds', min: 'minutes' }

/** How the link names a session: its id, as text. Null for what is not one. */
export const sessionKey = (session) => (session && session.id != null ? String(session.id).slice(0, 64) : null)

/** When a session started, ISO: the moment it was stamped with, else the one its id counts from. */
export function startedAt(session) {
  const t = Date.parse(session?.date)
  if (Number.isFinite(t)) return new Date(t).toISOString()
  const n = Number(session?.id)
  return Number.isFinite(n) && n > 0 ? new Date(n).toISOString() : new Date().toISOString()
}

/** The session as it starts, in the plan's shape — or null when there is nothing in it yet (a free session). */
export function sessionWorkout(session, { mapping = {}, repTarget } = {}) {
  const exercises = []
  const muscles = []
  for (const ex of session?.exercises || []) {
    if (!ex?.name) continue
    const t = effectiveRepTarget(ex, repTarget)
    exercises.push({
      name: ex.name,
      name_ar: arabicName(ex.name, mapping) || undefined,
      sets: Array.isArray(ex.sets) ? ex.sets.length : null,
      reps_min: t?.base,
      reps_max: t?.top,
      reps_unit: UNITS[ex.unit],
    })
    if (ex.muscle && !muscles.includes(ex.muscle)) muscles.push(ex.muscle)
  }
  const name = String(session?.planDayName || '').trim() || null
  if (!name && !exercises.length) return null
  // The day's kind as Home prints it («دفع», «سحب A»), for a plan's day.
  const w = name ? dayWord({ name, exercises: session.exercises || [] }) : null
  return {
    name,
    name_ar: w && w.word && !w.latin ? [w.word, w.variant].filter(Boolean).join(' ') : undefined,
    muscles,
    exercises,
  }
}

/**
 * What the link sends of a session, in the shared shape — or null.
 * @param {object} o
 * @param {string} o.id           the session, as sessionKey names it
 * @param {string} o.startedAt    ISO
 * @param {'active'|'finished'|'cancelled'} o.status
 * @param {string} [o.endedAt]    ISO, once it has ended
 * @param {object|null} [o.session]  the running session, for a start
 */
export function activeReport({ id, startedAt: at, status, endedAt, session = null, mapping = {}, repTarget } = {}) {
  let workout = null
  // A session whose exercises cannot be read still started: the start is said without them.
  if (status === 'active' && session) { try { workout = sessionWorkout(session, { mapping, repTarget }) } catch { workout = null } }
  return cleanActive({ v: ACTIVE_VERSION, id, started_at: at, status, ...(endedAt ? { ended_at: endedAt } : null), workout })
}

// ── «بدأ التمرين»: the session he has running, as an assistant is answered ──
//
// Hamza (28 Dec): when he presses «ابدأ التمرين» in Meran, his linked
// assistant should be able to see that he has started, to give him the
// day's workout. The phone reports a session once when it starts and
// once when it ends (src/assistantLink/link.js); this file only reads
// what it reported — it never infers a session from the clock or from
// the saved workouts:
//
//   'active'       the phone said a session started, and has not said it ended
//   'unconfirmed'  it said so more than six hours ago and nothing since: a
//                  phone that lost its network or a session left open — not
//                  answered as running
//   'finished'     it ended and was saved (it is then a workout like any other)
//   'cancelled'    it ended with nothing saved
//   'none'         the phone has reported no session at all (an app from
//                  before 28 Dec reports none): nothing is claimed either way
//   'unknown'      the store could not be read just now
//
// And beside it, `last_finished`: the last session he saved and ended
// («احفظ وأنهِ»). Hamza, the same evening: «خلي دوت يوصل له اشعار لما اخلص
// تمريني بس لما اسوي احفظ وانه الجلسة مو لما اتراجع». Only a saved
// session sets it; a session he drops, or leaves by «متابعة», never does,
// and neither hides it — so an assistant that asks later still finds the
// workout he finished, by an id it can tell from one it already saw.
//
// There is no push: an assistant sees this when it asks. Times are
// Riyadh's (+03:00), and `date` is Meran's day there, which turns at 03:00.
// Pure: no storage, no network.

import { cleanActive } from './shape.js'
import { appDay, TIMEZONE, DAY_STARTS_AT } from './plan.js'

export const STALE_AFTER_HOURS = 6
const HOUR = 3600000
const RIYADH_UTC_HOURS = 3

/** A moment as Riyadh reads it: '2026-12-28T18:05:12+03:00'. Null for what is not a moment. */
export function riyadhTime(v) {
  const t = typeof v === 'number' ? v : Date.parse(v)
  if (!Number.isFinite(t)) return null
  return new Date(t + RIYADH_UTC_HOURS * HOUR).toISOString().replace(/\.\d{3}Z$/, '+03:00')
}

const EMPTY = { in_progress: null, session_id: null, started_at: null, date: null, minutes_since_start: null, ended_at: null, workout: null }

/** The last session he saved and ended, as it is answered — or null when the phone has reported none. */
export function lastFinished(finished) {
  const f = cleanActive(finished)
  if (!f || f.status !== 'finished') return null
  const started = Date.parse(f.started_at)
  return { session_id: f.id, started_at: riyadhTime(started), ended_at: riyadhTime(f.ended_at), date: appDay(started) }
}

/**
 * get_active_workout's answer (and get_latest_workout's `active_workout`).
 * @param {object} o
 * @param {object|null} o.active       what the phone last reported (shape.js cleanActive), or null
 * @param {string|null} o.reportedAt   when it reported it
 * @param {object|null} [o.finished]   the last report that said 'finished' (kept apart by the store)
 * @param {number} [o.now]
 * @param {boolean} [o.unavailable]    the store could not answer
 */
export function activeWorkout({ active, reportedAt = null, finished = null, now = Date.now(), unavailable = false }) {
  if (unavailable) {
    const about = { last_finished: null, timezone: TIMEZONE, day_starts_at: DAY_STARTS_AT }
    return { status: 'unknown', ...EMPTY, reported_at: null, ...about, note: 'Whether a workout is running could not be read from Meran\'s server just now. Try again in a moment. Not guessed here.' }
  }
  const a = cleanActive(active)
  // A report that itself says 'finished' is the last finished one, whatever the store kept beside it.
  const about = { last_finished: lastFinished(a?.status === 'finished' ? a : finished), timezone: TIMEZONE, day_starts_at: DAY_STARTS_AT }
  if (!a) {
    return {
      status: 'none', ...EMPTY, reported_at: null, ...about,
      note: 'Meran on the phone has not reported a started workout. It reports one when «ابدأ التمرين» is pressed, from the app\'s update of 28 Dec 2026 on. Not guessed here.',
    }
  }
  const started = Date.parse(a.started_at)
  const head = {
    session_id: a.id,
    started_at: riyadhTime(started),
    date: appDay(started),
    minutes_since_start: Math.max(0, Math.round((now - started) / 60000)),
  }
  const tail = { reported_at: riyadhTime(reportedAt), ...about }
  if (a.status === 'active') {
    if (now - started > STALE_AFTER_HOURS * HOUR) {
      return {
        status: 'unconfirmed', in_progress: null, ...head, ended_at: null, workout: a.workout || null, ...tail,
        note: `The phone reported this session's start more than ${STALE_AFTER_HOURS} hours ago and has not reported its end — it may have lost its network, or the session was left open. Not taken as running.`,
      }
    }
    return { status: 'active', in_progress: true, ...head, ended_at: null, workout: a.workout || null, ...tail, note: null }
  }
  return {
    status: a.status, in_progress: false, ...head, ended_at: riyadhTime(a.ended_at), workout: null, ...tail,
    note: a.status === 'finished'
      ? 'The last session the phone reported has ended and was saved: it is among the saved workouts.'
      : 'The last session the phone reported ended with nothing saved — it was dropped, not finished. The last one he did finish, if any, is in last_finished.',
  }
}

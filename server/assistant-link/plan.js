// ── Today's plan and the days ahead, as an assistant is answered ──
//
// Hamza (22 Dec): «خطة اليوم حسب توقيت الرياض: تمرين أو راحة، نوع
// التمرين، وهل تم إنجازه. جدول التمارين وأيام الراحة القادمة … إذا كانت
// المعلومات غير مسجلة، أرجِع null بدل اختلاقها».
//
// Meran's plan is not a calendar: which day is a workout and which is a
// rest comes out of the app's own engine on the phone, from the sessions
// he really did. So the phone works the days out and sends them dated
// (src/assistantLink/plan.js), and this file only picks from what it
// sent — it never plans a day itself:
//
//   'current'    the phone worked the plan out today: answered as it is
//   'projected'  it worked it out on an earlier day, and every day since
//                went the way it expected (a planned workout has a saved
//                session, a rest day has none): the app would show the
//                same, so its day for today is answered
//   'unknown'    nothing was sent yet, or a day since did not go to plan.
//                The app re-plans the days after it when it is next
//                opened; until then the answer is null, not a guess
//
// «اليوم» is Meran's day in Riyadh: the app's day turns at 03:00
// (src/day.js), so a session at 1 a.m. belongs to the evening before.
// Pure: no storage, no network.

import { cleanPlan } from './shape.js'

export const TIMEZONE = 'Asia/Riyadh'
export const DAY_STARTS_AT = '03:00'
const RIYADH_UTC_HOURS = 3      // all year: no daylight saving
const DAY_START_HOUR = 3        // as src/day.js
const HOUR = 3600000
const DAY = 86400000
export const UPCOMING_DEFAULT = 7
export const UPCOMING_MAX = 14

/** Meran's day in Riyadh at `now`, 'YYYY-MM-DD'. */
export const appDay = (now = Date.now()) =>
  new Date(now + (RIYADH_UTC_HOURS - DAY_START_HOUR) * HOUR).toISOString().slice(0, 10)

const stamp = (iso) => Date.parse(`${iso}T12:00:00Z`)
const addDays = (iso, n) => new Date(stamp(iso) + n * DAY).toISOString().slice(0, 10)
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const weekday = (iso) => WEEKDAYS[new Date(stamp(iso)).getUTCDay()]

/** Where the stored plan stands on `today`: { status, why?, day? }. */
export function standing(plan, trained, today, { unavailable = false } = {}) {
  if (unavailable) return { status: 'unknown', why: 'unavailable' }
  if (!plan) return { status: 'unknown', why: 'not_synced' }
  if (plan.today === today) return { status: 'current' }
  if (plan.today > today) return { status: 'unknown', why: 'not_covered' }
  const byDate = new Map(plan.days.map(d => [d.date, d]))
  for (let g = plan.today; g < today; g = addDays(g, 1)) {
    const d = byDate.get(g)
    if (!d) return { status: 'unknown', why: 'not_covered' }
    const did = d.done === true || trained.has(g)
    if ((d.kind === 'workout') !== did) return { status: 'unknown', why: 'off_plan', day: g }
  }
  return byDate.has(today) ? { status: 'projected' } : { status: 'unknown', why: 'not_covered' }
}

function noteFor(st, plan) {
  if (st.status === 'current') return null
  if (st.status === 'projected') return `Worked out by the app on ${plan.today}; the phone has not sent a newer plan since.`
  if (st.why === 'unavailable') return 'The plan could not be read from Meran\'s server just now. Try again in a moment. Not guessed here.'
  if (st.why === 'not_synced') return 'Meran on the phone has not sent its plan yet. It is sent the next time the app is opened. Not guessed here.'
  if (st.why === 'off_plan') {
    return `The phone last sent the plan on ${plan.today}, and ${st.day} did not go the way that plan expected, `
      + 'so the app re-plans the days after it when it is next opened. Not guessed here.'
  }
  return `The plan the phone last sent (${plan.today}) does not cover this day. It is refreshed the next time the app is opened. Not guessed here.`
}

const read = ({ plan, sessionDays = [], now = Date.now(), unavailable = false }) => {
  const today = appDay(now)
  const p = unavailable ? null : cleanPlan(plan)
  const trained = new Set(Array.isArray(sessionDays) ? sessionDays : [])
  const st = standing(p, trained, today, { unavailable })
  return { today, p, trained, st }
}
const about = (p, st, syncedAt) => ({
  has_plan: p ? p.has_plan : null,
  plan_status: st.status,
  plan_synced_at: p && syncedAt ? syncedAt : null,
})

/**
 * get_today_plan's answer.
 * @param {object} o
 * @param {object|null} o.plan         the stored plan (shape.js cleanPlan), or null
 * @param {string|null} o.syncedAt     when the phone last sent it
 * @param {string[]} o.sessionDays     the days that have a saved session
 * @param {number} [o.now]
 * @param {boolean} [o.unavailable]    the store could not answer for the plan
 */
export function todayPlan({ plan, syncedAt = null, sessionDays = [], now = Date.now(), unavailable = false }) {
  const { today, p, trained, st } = read({ plan, sessionDays, now, unavailable })
  const head = { date: today, weekday: weekday(today), timezone: TIMEZONE, day_starts_at: DAY_STARTS_AT }
  if (st.status === 'unknown') {
    return { ...head, kind: null, done: null, workout: null, ...about(p, st, syncedAt), note: noteFor(st, p) }
  }
  const d = p.days.find(x => x.date === today)
  const isWorkout = d.kind === 'workout'
  return {
    ...head,
    kind: d.kind,
    // A saved session of today counts even when the plan was sent before it.
    done: isWorkout ? d.done === true || trained.has(today) : null,
    workout: isWorkout ? d.workout || null : null,
    ...about(p, st, syncedAt),
    note: noteFor(st, p),
  }
}

/** get_upcoming_schedule's answer: the days after today, as the app expects them. */
export function upcomingSchedule({ plan, syncedAt = null, sessionDays = [], now = Date.now(), days = UPCOMING_DEFAULT, unavailable = false }) {
  const { today, p, st } = read({ plan, sessionDays, now, unavailable })
  const n = Number.isInteger(days) ? Math.min(UPCOMING_MAX, Math.max(1, days)) : UPCOMING_DEFAULT
  const head = { from: addDays(today, 1), timezone: TIMEZONE, day_starts_at: DAY_STARTS_AT }
  if (st.status === 'unknown') {
    return { ...head, days: [], count: 0, ...about(p, st, syncedAt), note: noteFor(st, p) }
  }
  const list = p.days.filter(d => d.date > today).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, n).map(d => ({
    date: d.date,
    weekday: weekday(d.date),
    kind: d.kind,
    workout: d.kind === 'workout' ? d.workout || null : null,
  }))
  const assumed = 'These are the days as the app expects them if each planned workout is done on its day; a missed or an extra workout moves the days after it.'
  const own = noteFor(st, p)
  return { ...head, days: list, count: list.length, ...about(p, st, syncedAt), note: own ? `${own} ${assumed}` : assumed }
}

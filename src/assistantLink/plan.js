// ── His plan, as an assistant may see it ──────────────────────
//
// Hamza (22 Dec): «خطة اليوم … تمرين أو راحة، نوع التمرين، وهل تم
// إنجازه. جدول التمارين وأيام الراحة القادمة. التمارين المخطط لها
// والمجموعات والتكرارات المطلوبة.»
//
// Meran's plan is not a calendar. Whether a day is a workout or a rest
// comes out of the recovery engine, from the sessions he really did
// (src/recovery.js); which workout comes next is the plan's own counter
// (hf_plan_index); what the day holds is «خطتي» — his saved swaps, his own
// rep ranges, the exercise whose turn it is («بالتناوب»). None of that can
// be worked out on a server that holds only his shared sessions, so the
// phone works the days out here, with the app's own functions, and sends
// them dated: today and the two weeks after it.
//
// The days ahead are the engine's own answer to «what is that day, if
// each planned workout before it is done on its day» — the same question
// its «بكرة …» lines ask. A missed or an extra workout moves them, and the
// server knows to stop answering then (server/assistant-link/plan.js).
//
// Reads, never writes: nothing here touches his plan, his sessions or a
// stored key. What leaves is the shared plan shape and nothing else
// (shape.js cleanPlan) — no weights, no rest seconds, no streak, no rest
// day balance, no deload.
// Pure: no storage, no network.

import { cleanPlan, PLAN_VERSION } from '../../server/assistant-link/shape.js'
import { dayKey, todayKey } from '../day.js'
import { computeRecovery, DAY_STATUS, addDays } from '../recovery.js'
import { effectiveRow, muscleOf, sessionPlanDay } from '../plan/view.js'
import { rotationOf, rotationTurn } from '../plan/rotate.js'
import { arabicName } from '../exerciseMedia.js'
import { dayWord } from '../components/home/dayParts.js'

/** How many days after today are laid out. */
export const PLAN_DAYS_AHEAD = 14

const UNITS = { sec: 'seconds', min: 'minutes' }
const when = (s) => Number(s?.id) || Date.parse(s?.date) || 0
// A workout still to come, as the engine would see it once done: a session of that day.
const standIn = (day) => ({ id: 0, date: `${day}T12:00:00`, exercises: [] })

/**
 * Plan day `d` as a session will run it.
 * @param {number} turn  how many times this day has already been laid out
 *   (a row that takes turns is on its next name each time)
 */
function plannedWorkout(plan, d, { subs, mapping, repTarget, sessions, turn = 0 }) {
  const day = plan?.weeklySchedule?.[d]
  if (!day) return null
  const exercises = []
  const muscles = []
  ;(day.exercises || []).forEach((ex, j) => {
    const row = effectiveRow(plan, d, j, { subs, repTarget })
    if (!row?.name) return
    let name = row.name
    let muscle = row.muscle
    if (row.rotate) {
      const due = rotationTurn(plan, d, rotationOf(ex), sessions, { mapping })?.due || 0
      name = row.rotate[(due + turn) % row.rotate.length] || row.name
      if (name !== row.name) muscle = muscleOf(name, row.muscle)
    }
    exercises.push({
      name,
      name_ar: arabicName(name, mapping) || undefined,
      sets: row.sets,
      reps_min: row.reps?.base,
      reps_max: row.reps?.top,
      reps_unit: UNITS[row.unit],
    })
    if (muscle && !muscles.includes(muscle)) muscles.push(muscle)
  })
  // The day's kind as Home prints it («دفع», «سحب A»); a name it has no word for stays as it is.
  const w = dayWord(day)
  return {
    name: String(day.name || '').trim() || null,
    name_ar: w.word && !w.latin ? [w.word, w.variant].filter(Boolean).join(' ') : undefined,
    muscles,
    exercises,
  }
}

/**
 * Today and the days ahead, in the shared plan shape — or null when
 * there is nothing to say.
 * @param {object} o
 * @param {object[]} o.sessions   his saved sessions
 * @param {object|null} o.plan    hf_plan
 * @param {number} o.planIndex    hf_plan_index: the plan day reached
 * @param {object} o.subs         hf_exercise_subs
 * @param {object} o.mapping      his exercise names
 * @param {object} o.repTarget    his Settings rep target
 * @param {object} o.config       hf_recovery
 * @param {string} [o.today]      the app's day
 */
export function planSnapshot({
  sessions = [], plan = null, planIndex = 0, subs = {}, mapping = {}, repTarget, config = {},
  today = todayKey(), ahead = PLAN_DAYS_AHEAD,
} = {}) {
  const list = (sessions || []).filter(s => s && s.date)
  const n = Array.isArray(plan?.weeklySchedule) ? plan.weeklySchedule.length : 0
  const at = (i) => ((Math.round(i) % n) + n) % n
  const ctx = { subs: subs || {}, mapping: mapping || {}, repTarget }
  const laid = new Map()
  const lay = (d) => {
    const turn = laid.get(d) || 0
    laid.set(d, turn + 1)
    return plannedWorkout(plan, d, { ...ctx, sessions: list, turn })
  }

  const days = []
  const toCome = []                               // workouts not done yet, as if done on their day
  let next = Number.isFinite(Number(planIndex)) ? Number(planIndex) : 0
  const workoutDay = (date, extra) => {
    days.push({ date, kind: 'workout', ...extra, workout: n ? lay(at(next)) : null })
    next += 1
    toCome.push(standIn(date))
  }

  const status = computeRecovery(list, config || {}, today).status
  if (status === DAY_STATUS.COMPLETED) {
    // Done: the plan day today's session ran, as it stood before it (the
    // counter has moved on). A free session has no plan day behind it.
    const before = list.filter(s => dayKey(s.date) < today)
    const mine = list.filter(s => dayKey(s.date) === today).sort((a, b) => when(b) - when(a))
    let workout = null
    for (const s of n ? mine : []) {
      const d = sessionPlanDay(plan, s)
      if (d == null) continue
      workout = plannedWorkout(plan, d, { ...ctx, sessions: before, turn: 0 })
      break
    }
    days.push({ date: today, kind: 'workout', done: true, workout })
  } else if (status === DAY_STATUS.WORKOUT) {
    workoutDay(today, { done: false })
  } else {
    days.push({ date: today, kind: 'rest' })      // the cycle's own rest, or one he took
  }

  for (let i = 1; i <= ahead; i++) {
    const date = addDays(today, i)
    const then = computeRecovery([...list, ...toCome], config || {}, date).status
    if (then === DAY_STATUS.WORKOUT) workoutDay(date)
    else days.push({ date, kind: 'rest' })
  }
  return cleanPlan({ v: PLAN_VERSION, today, has_plan: n > 0, days })
}

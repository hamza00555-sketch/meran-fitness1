// ── What an assistant may see of a workout — and nothing else ──
//
// Hamza: «شارك فقط تاريخ الحصة، أسماء التمارين، الأوزان ووحداتها،
// الجولات والعدات». This is that list as code, and the one place it is
// decided. The phone runs a session through it before anything leaves
// (src/assistantLink/project.js) and the server runs what it stored
// through it again before an assistant reads it, so a field that is not
// here cannot get out even if something upstream sends it.
//
//   { date: '2026-12-21',
//     exercises: [ { name: 'Leg Press', name_ar: 'دفع أرجل جهاز',
//                    sets: [ { weight: 95, unit: 'kg', reps: 12 }, … ] } ] }
//
// A set's `weight` is null for a bodyweight set (then no unit). A timed
// set says so: `reps_unit: 'seconds' | 'minutes'` (a plank's 45).
// Pure: no DOM, no storage — shared by the app and the server.

export const WEIGHT_UNIT = 'kg'
export const REPS_UNITS = { sec: 'seconds', min: 'minutes', seconds: 'seconds', minutes: 'minutes' }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const text = (v, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const round = (n, step) => Math.round(n / step) * step

/** One set in the shared shape, or null if it says nothing. */
export function cleanSet(s) {
  if (!s || typeof s !== 'object') return null
  const w = Number(s.weight)
  const r = Number(s.reps)
  const weight = Number.isFinite(w) && w > 0 && w < 2000 ? Math.round(round(w, 0.05) * 100) / 100 : null
  const reps = Number.isFinite(r) && r > 0 && r < 100000 ? Math.round(r) : 0
  if (weight == null && !reps) return null
  const out = weight == null ? { weight: null, reps } : { weight, unit: WEIGHT_UNIT, reps }
  const unit = REPS_UNITS[s.reps_unit]
  if (unit) out.reps_unit = unit
  return out
}

/** One exercise in the shared shape, or null if it has no name or no set. */
export function cleanExercise(ex) {
  if (!ex || typeof ex !== 'object') return null
  const name = text(ex.name)
  const sets = (Array.isArray(ex.sets) ? ex.sets : []).slice(0, 60).map(cleanSet).filter(Boolean)
  if (!name || !sets.length) return null
  const out = { name }
  const ar = text(ex.name_ar)
  if (ar && ar !== name) out.name_ar = ar
  out.sets = sets
  return out
}

/** One workout in the shared shape, or null if it has no date or no exercise. */
export function cleanWorkout(w) {
  if (!w || typeof w !== 'object' || !DAY.test(w.date || '')) return null
  const exercises = (Array.isArray(w.exercises) ? w.exercises : []).slice(0, 60).map(cleanExercise).filter(Boolean)
  return exercises.length ? { date: w.date, exercises } : null
}

/** Every key a shared workout may carry, for the test that nothing else leaks. */
export const SHARED_KEYS = {
  workout: ['date', 'exercises'],
  exercise: ['name', 'name_ar', 'sets'],
  set: ['weight', 'unit', 'reps', 'reps_unit'],
}

// ── What he asked to be readable «إذا كانت مسجلة» ─────────────
//
// Hamza (22 Dec): «تقييم الطاقة قبل وبعد التمرين، صعوبة التمرين
// والملاحظات، إذا كانت مسجلة … إذا كانت المعلومات غير مسجلة، أرجِع null
// بدل اختلاقها». Meran has no place to record any of the four, so no
// session carries them and nothing of them leaves the phone or is stored:
// an answer names each one and says null. The day the app records one,
// it is added to the shape above and read from there.
export const NOT_RECORDED = ['energy_before', 'energy_after', 'difficulty', 'notes']

/** A stored workout as an assistant is answered: the shared shape, and null for what the app does not record. */
export function answerWorkout(w) {
  const clean = cleanWorkout(w)
  if (!clean) return null
  for (const k of NOT_RECORDED) clean[k] = null
  return clean
}

// ── The plan, as an assistant may see it ──────────────────────
//
// Hamza (22 Dec): «خطة اليوم … تمرين أو راحة، نوع التمرين، وهل تم
// إنجازه. جدول التمارين وأيام الراحة القادمة. التمارين المخطط لها
// والمجموعات والتكرارات المطلوبة.» The phone works the days out with the
// app's own engine (src/assistantLink/plan.js) and sends them dated; this
// is the list of what they may carry, decided here like the workout's:
//
//   { v: 1, today: '2026-12-22', has_plan: true,
//     days: [ { date: '2026-12-22', kind: 'workout', done: false,
//               workout: { name: 'Push A', name_ar: 'دفع A', muscles: ['Chest', 'Triceps'],
//                          exercises: [ { name: 'Bench Press', name_ar: 'بنش برس',
//                                         sets: 3, reps_min: 12, reps_max: 15 } ] } },
//             { date: '2026-12-23', kind: 'rest' }, … ] }
//
// `today` is the day the phone worked it out on. A workout day with no
// plan behind it (he trains free) has `workout: null`; a timed exercise
// says `reps_unit`. No weights, no rest seconds, no streak, no balance.

export const PLAN_VERSION = 1
export const PLAN_KINDS = ['workout', 'rest']
const count = (v, max) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 1 && n <= max ? Math.round(n) : null
}

/** One planned exercise, or null if it has no name. */
export function cleanPlannedExercise(ex) {
  if (!ex || typeof ex !== 'object') return null
  const name = text(ex.name)
  if (!name) return null
  const out = { name }
  const ar = text(ex.name_ar)
  if (ar && ar !== name) out.name_ar = ar
  out.sets = count(ex.sets, 20)
  const lo = count(ex.reps_min, 99999), hi = count(ex.reps_max, 99999)
  // A range is both ends or neither: half of one is not a target.
  out.reps_min = lo != null && hi != null ? Math.min(lo, hi) : null
  out.reps_max = lo != null && hi != null ? Math.max(lo, hi) : null
  const unit = REPS_UNITS[ex.reps_unit]
  if (unit) out.reps_unit = unit
  return out
}

/** A plan day's workout, or null when it says nothing. */
function cleanPlannedWorkout(w) {
  if (!w || typeof w !== 'object') return null
  const name = text(w.name, 60) || null
  const exercises = (Array.isArray(w.exercises) ? w.exercises : []).slice(0, 40).map(cleanPlannedExercise).filter(Boolean)
  if (!name && !exercises.length) return null
  const out = { name }
  const ar = text(w.name_ar, 60)
  if (ar && ar !== name) out.name_ar = ar
  out.muscles = [...new Set((Array.isArray(w.muscles) ? w.muscles : []).map(m => text(m, 24)).filter(Boolean))].slice(0, 12)
  out.exercises = exercises
  return out
}

/** The plan in the shared shape, or null when it is not one (then nothing is stored). */
export function cleanPlan(p) {
  if (!p || typeof p !== 'object' || p.v !== PLAN_VERSION || !DAY.test(p.today || '')) return null
  if (!Array.isArray(p.days) || !p.days.length || p.days.length > 40) return null
  const days = []
  for (const d of p.days) {
    if (!d || typeof d !== 'object' || !DAY.test(d.date || '') || !PLAN_KINDS.includes(d.kind)) return null
    const out = { date: d.date, kind: d.kind }
    if (d.kind === 'workout') {
      if (typeof d.done === 'boolean') out.done = d.done
      out.workout = cleanPlannedWorkout(d.workout)
    }
    days.push(out)
  }
  return { v: PLAN_VERSION, today: p.today, has_plan: p.has_plan === true, days }
}

/** Every key a shared plan may carry, for the test that nothing else leaks. */
export const PLAN_KEYS = {
  plan: ['v', 'today', 'has_plan', 'days'],
  day: ['date', 'kind', 'done', 'workout'],
  workout: ['name', 'name_ar', 'muscles', 'exercises'],
  exercise: ['name', 'name_ar', 'sets', 'reps_min', 'reps_max', 'reps_unit'],
}

// ── A workout he has just started, as an assistant may see it ──
//
// Hamza (28 Dec): when he presses «ابدأ التمرين» the linked assistant
// should be able to see that he has started — so it can give him the
// day's workout. The phone says so once when a session starts and once
// when it ends (src/assistantLink/active.js, link.js); this is what that
// may carry, and nothing else:
//
//   { v: 1, id: '1766941512000', started_at: '2026-12-28T15:05:12.000Z',
//     status: 'active',
//     workout: { name: 'Push A', name_ar: 'دفع A', muscles: ['Chest'],
//                exercises: [ { name: 'Bench Press', sets: 4, reps_min: 12, reps_max: 15 } ] } }
//   { v: 1, id: '…', started_at: '…', status: 'finished', ended_at: '…', workout: null }
//
// `status` is 'active', 'finished' (it was saved) or 'cancelled' (it ended
// with nothing saved). `workout` is the session as it started, in the
// plan's shape — null for a session with nothing in it yet, and once it
// has ended (what he did is then a saved workout like any other). No
// weights, no sets as he ticks them, no deload, no title of his own.

export const ACTIVE_VERSION = 1
export const ACTIVE_STATUSES = ['active', 'finished', 'cancelled']
const FROM = Date.UTC(2020, 0, 1), UNTIL = Date.UTC(2100, 0, 1)
/** A moment as an ISO string, or null when it is not one. */
const instant = (v) => {
  if (typeof v !== 'string' || v.length > 40) return null
  const t = Date.parse(v)
  return Number.isFinite(t) && t > FROM && t < UNTIL ? new Date(t).toISOString() : null
}

/** The start (or the end) of a session in the shared shape, or null when it is not one (then nothing is stored). */
export function cleanActive(a) {
  if (!a || typeof a !== 'object' || a.v !== ACTIVE_VERSION) return null
  const id = text(a.id, 64)
  const started_at = instant(a.started_at)
  if (!id || !started_at || !ACTIVE_STATUSES.includes(a.status)) return null
  const out = { v: ACTIVE_VERSION, id, started_at, status: a.status }
  if (a.status !== 'active') {
    const ended = instant(a.ended_at)
    if (ended) out.ended_at = ended
  }
  out.workout = a.status === 'active' ? cleanPlannedWorkout(a.workout) : null
  return out
}

/** Every key the start of a session may carry, for the test that nothing else leaks. */
export const ACTIVE_KEYS = {
  active: ['v', 'id', 'started_at', 'status', 'ended_at', 'workout'],
  workout: PLAN_KEYS.workout,
  exercise: PLAN_KEYS.exercise,
}

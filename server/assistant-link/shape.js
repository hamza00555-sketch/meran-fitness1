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

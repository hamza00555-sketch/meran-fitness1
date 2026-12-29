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

// ── What an assistant may ask to be changed ───────────────────
//
// Hamza (29 Dec): «ابا دوت يقدر يتحكم بالتطبيق بالكامل» — and, asked what
// that should cover and how: his plan («خطتي»), the weights of today's
// session, his settings (reps, days a week, deload, skipping a plan day);
// not his saved log; and «كله بموافقتي»: every change is a request he
// sees in Meran and nothing is applied until he approves it there.
//
// So an assistant never changes anything. It files a request in one of
// the shapes below; the phone shows it, and on his approval applies it
// with the app's own functions, by the app's own rules
// (src/assistantLink/requests.js). This is the list of what a request may
// say — decided here, like everything else that crosses the link. The
// phone checks it again before it shows it and again before it applies it.
//
//   { v: 1, kind: 'plan_edit', note?, changes: [ { op, day, exercise, … } ] }
//       op 'set_sets' { sets }  'set_reps' { reps_min, reps_max }  'set_rest' { rest_seconds }
//          'swap' { to }  'add' { sets?, muscle? }  'remove'  'move' { position }
//   { v: 1, kind: 'new_plan', note?, plan: { name, days: [ { name, exercises: [ { name, sets, … } ] } ] } }
//   { v: 1, kind: 'today_weights', note?, date, exercises: [ { name, weight?, reps? } ] }
//   { v: 1, kind: 'settings', note?, rep_target?, days_per_week?, deload?, skip_day? }
//
// `day` is a plan day's name as the plan tools give it; `exercise` an
// exercise's name. `note` is the assistant's own words to him, shown as
// such. There is no shape for his saved sessions, his streak, his rest-day
// balance, his profile, or the link itself: none of those can be asked for.

export const REQUEST_VERSION = 1
export const REQUEST_KINDS = ['plan_edit', 'new_plan', 'today_weights', 'settings']
export const PLAN_OPS = ['set_sets', 'set_reps', 'set_rest', 'swap', 'add', 'remove', 'move']
export const REQUEST_LIMITS = {
  sets: [1, 6], reps: [1, 100], rest: [0, 600], weight: [0.25, 500],
  daysPerWeek: [3, 4, 5, 6], deloadDays: [3, 21], deloadPercent: [10, 60],
  changes: 30, planDays: 7, dayExercises: 15, todayExercises: 40, note: 300,
}
const L = REQUEST_LIMITS
const whole = (v, [lo, hi]) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null)
const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k) && o[k] != null

/** One change to a row of his plan — { change } or { problem }. */
function checkChange(c, at) {
  const where = `changes[${at}]`
  if (!c || typeof c !== 'object') return { problem: `${where} is not an object.` }
  if (!PLAN_OPS.includes(c.op)) return { problem: `${where}.op must be one of ${PLAN_OPS.join(', ')}.` }
  const day = text(c.day, 60), exercise = text(c.exercise)
  if (!day) return { problem: `${where}.day is required: the plan day's name, as get_today_plan and get_upcoming_schedule give it.` }
  if (!exercise) return { problem: `${where}.exercise is required: the exercise's name.` }
  const out = { op: c.op, day, exercise }
  if (c.op === 'set_sets') {
    out.sets = whole(c.sets, L.sets)
    if (out.sets == null) return { problem: `${where}.sets must be a whole number from ${L.sets[0]} to ${L.sets[1]}.` }
  } else if (c.op === 'set_reps') {
    const lo = whole(c.reps_min, L.reps), hi = whole(c.reps_max, L.reps)
    if (lo == null || hi == null || lo > hi) return { problem: `${where} needs reps_min and reps_max, whole numbers from ${L.reps[0]} to ${L.reps[1]}, reps_min not above reps_max.` }
    out.reps_min = lo; out.reps_max = hi
  } else if (c.op === 'set_rest') {
    out.rest_seconds = whole(c.rest_seconds, L.rest)
    if (out.rest_seconds == null) return { problem: `${where}.rest_seconds must be a whole number from ${L.rest[0]} to ${L.rest[1]}.` }
  } else if (c.op === 'swap') {
    out.to = text(c.to)
    if (!out.to || out.to.toLowerCase() === exercise.toLowerCase()) return { problem: `${where}.to is required: the exercise to put in its place.` }
  } else if (c.op === 'add') {
    if (has(c, 'sets')) { out.sets = whole(c.sets, L.sets); if (out.sets == null) return { problem: `${where}.sets must be a whole number from ${L.sets[0]} to ${L.sets[1]}.` } }
    const muscle = text(c.muscle, 24)
    if (muscle) out.muscle = muscle
  } else if (c.op === 'move') {
    out.position = whole(c.position, [1, 40])
    if (out.position == null) return { problem: `${where}.position must be the place in the day, counted from 1.` }
  }
  return { change: out }
}

/** One exercise of a new plan — { exercise } or { problem }. */
function checkPlanExercise(x, where) {
  if (!x || typeof x !== 'object') return { problem: `${where} is not an object.` }
  const name = text(x.name)
  if (!name) return { problem: `${where}.name is required.` }
  const out = { name, sets: has(x, 'sets') ? whole(x.sets, L.sets) : 3 }
  if (out.sets == null) return { problem: `${where}.sets must be a whole number from ${L.sets[0]} to ${L.sets[1]}.` }
  if (has(x, 'reps_min') || has(x, 'reps_max')) {
    const lo = whole(x.reps_min, L.reps), hi = whole(x.reps_max, L.reps)
    if (lo == null || hi == null || lo > hi) return { problem: `${where} needs both reps_min and reps_max (${L.reps[0]}–${L.reps[1]}), or neither.` }
    out.reps_min = lo; out.reps_max = hi
  }
  if (has(x, 'rest_seconds')) {
    out.rest_seconds = whole(x.rest_seconds, L.rest)
    if (out.rest_seconds == null) return { problem: `${where}.rest_seconds must be a whole number from ${L.rest[0]} to ${L.rest[1]}.` }
  }
  const muscle = text(x.muscle, 24)
  if (muscle) out.muscle = muscle
  return { exercise: out }
}

/**
 * A request, checked: { ok: true, data } in the shared shape, or
 * { ok: false, problems: [...] } in words an assistant can act on.
 */
export function checkRequest(r) {
  const fail = (...problems) => ({ ok: false, problems })
  if (!r || typeof r !== 'object' || r.v !== REQUEST_VERSION || !REQUEST_KINDS.includes(r.kind)) return fail('Not a change request.')
  const out = { v: REQUEST_VERSION, kind: r.kind }
  const note = text(r.note, L.note)
  if (note) out.note = note
  const problems = []

  if (r.kind === 'plan_edit') {
    const list = Array.isArray(r.changes) ? r.changes : []
    if (!list.length || list.length > L.changes) return fail(`changes must hold 1 to ${L.changes} changes.`)
    out.changes = []
    list.forEach((c, i) => { const k = checkChange(c, i); if (k.problem) problems.push(k.problem); else out.changes.push(k.change) })
  } else if (r.kind === 'new_plan') {
    const p = r.plan
    const days = Array.isArray(p?.days) ? p.days : []
    if (!days.length || days.length > L.planDays) return fail(`plan.days must hold 1 to ${L.planDays} days.`)
    out.plan = { name: text(p.name, 40) || null, days: [] }
    days.forEach((d, i) => {
      const name = text(d?.name, 40)
      const xs = Array.isArray(d?.exercises) ? d.exercises : []
      if (!name) problems.push(`plan.days[${i}].name is required.`)
      if (!xs.length || xs.length > L.dayExercises) { problems.push(`plan.days[${i}].exercises must hold 1 to ${L.dayExercises} exercises.`); return }
      const exercises = []
      xs.forEach((x, j) => { const k = checkPlanExercise(x, `plan.days[${i}].exercises[${j}]`); if (k.problem) problems.push(k.problem); else exercises.push(k.exercise) })
      const seen = new Set()
      for (const x of exercises) { const key = x.name.toLowerCase(); if (seen.has(key)) problems.push(`plan.days[${i}] has «${x.name}» twice.`); seen.add(key) }
      out.plan.days.push({ name, exercises })
    })
  } else if (r.kind === 'today_weights') {
    if (!DAY.test(r.date || '')) return fail('date is missing.')
    out.date = r.date
    const xs = Array.isArray(r.exercises) ? r.exercises : []
    if (!xs.length || xs.length > L.todayExercises) return fail(`exercises must hold 1 to ${L.todayExercises} exercises.`)
    out.exercises = []
    const seen = new Set()
    xs.forEach((x, i) => {
      const where = `exercises[${i}]`
      const name = text(x?.name)
      if (!name) { problems.push(`${where}.name is required.`); return }
      if (seen.has(name.toLowerCase())) { problems.push(`«${name}» is there twice.`); return }
      seen.add(name.toLowerCase())
      const item = { name }
      if (has(x, 'weight')) {
        const w = Number(x.weight)
        if (typeof x.weight !== 'number' || !Number.isFinite(w) || w < L.weight[0] || w > L.weight[1]) { problems.push(`${where}.weight must be kilograms, from ${L.weight[0]} to ${L.weight[1]}.`); return }
        item.weight = Math.round(w * 4) / 4
      }
      if (has(x, 'reps')) {
        item.reps = whole(x.reps, L.reps)
        if (item.reps == null) { problems.push(`${where}.reps must be a whole number from ${L.reps[0]} to ${L.reps[1]}.`); return }
      }
      if (!('weight' in item) && !('reps' in item)) { problems.push(`${where} needs a weight, reps, or both.`); return }
      out.exercises.push(item)
    })
  } else {
    if (has(r, 'rep_target')) {
      const lo = whole(r.rep_target?.min, L.reps), hi = whole(r.rep_target?.max, L.reps)
      // A target is a range to work up through (progression.js): its top is above its bottom.
      if (lo == null || hi == null || lo >= hi) problems.push(`rep_target needs min and max, whole numbers from ${L.reps[0]} to ${L.reps[1]}, min below max.`)
      else out.rep_target = { min: lo, max: hi }
    }
    if (has(r, 'days_per_week')) {
      if (!L.daysPerWeek.includes(r.days_per_week)) problems.push(`days_per_week must be one of ${L.daysPerWeek.join(', ')}.`)
      else out.days_per_week = r.days_per_week
    }
    if (has(r, 'deload')) {
      if (r.deload?.action === 'end') out.deload = { action: 'end' }
      else if (r.deload?.action === 'start') {
        const days = whole(r.deload.days, L.deloadDays), percent = whole(r.deload.percent, L.deloadPercent)
        if (days == null || percent == null) problems.push(`deload start needs days (${L.deloadDays[0]}–${L.deloadDays[1]}) and percent (${L.deloadPercent[0]}–${L.deloadPercent[1]}).`)
        else out.deload = { action: 'start', days, percent }
      } else problems.push('deload.action must be "start" or "end".')
    }
    if (r.skip_day === true) out.skip_day = true
    if (!problems.length && !('rep_target' in out) && !('days_per_week' in out) && !('deload' in out) && !('skip_day' in out)) {
      return fail('Nothing to change: give rep_target, days_per_week, deload or skip_day.')
    }
  }
  return problems.length ? { ok: false, problems } : { ok: true, data: out }
}

/** A request in the shared shape, or null when it is not one (then nothing is stored, shown or applied). */
export const cleanRequest = (r) => { const k = checkRequest(r); return k.ok ? k.data : null }

/** How a request ended, as the phone reports it: { reason? } in a few plain words — nothing else. */
export function cleanOutcome(o) {
  if (!o || typeof o !== 'object') return null
  const reason = text(o.reason, 200)
  return reason ? { reason } : null
}

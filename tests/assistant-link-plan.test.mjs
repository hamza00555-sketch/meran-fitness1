// Specs for what a linked assistant may read of Hamza's plan (22 Dec 2026):
//
//   «أبغى تطوّر تكامل MCP الحالي … بدون فك الربط الحالي أو طلب رمز جديد.
//    أضف إمكانية قراءة: خطة اليوم حسب توقيت الرياض: تمرين أو راحة، نوع
//    التمرين، وهل تم إنجازه. جدول التمارين وأيام الراحة القادمة. التمارين
//    المخطط لها والمجموعات والتكرارات المطلوبة. تقييم الطاقة قبل وبعد
//    التمرين، صعوبة التمرين والملاحظات، إذا كانت مسجلة. حافظ على رابط MCP
//    الحالي ونظام OAuth والاتصالات الموجودة وصلاحيات القراءة فقط. حدّث
//    الأدوات الموجودة بشكل متوافق مع الإصدارات السابقة … لا تغيّر
//    البيانات الأصلية … إذا كانت المعلومات غير مسجلة، أرجِع null بدل
//    اختلاقها.»
//
//   node --test tests/assistant-link-plan.test.mjs
//
// Each line of that is a test here. The store is the real schema.sql in an
// in-process Postgres, and the upgrade test starts from the schema that
// was live when he linked (tests/fixtures/assistant-link-schema-3.17.sql).

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

globalThis.localStorage = {
  _d: new Map(),
  getItem(k) { return this._d.has(k) ? this._d.get(k) : null },
  setItem(k, v) { this._d.set(k, String(v)) },
  removeItem(k) { this._d.delete(k) },
  clear() { this._d.clear() },
  key(i) { return [...this._d.keys()][i] ?? null },
  get length() { return this._d.size },
}

const { cleanPlan, PLAN_KEYS, NOT_RECORDED, answerWorkout, SHARED_KEYS } = await import('../server/assistant-link/shape.js')
const { appDay, todayPlan, upcomingSchedule, standing } = await import('../server/assistant-link/plan.js')
const { TOOLS, SCOPE, MODERN, REQUEST_TOOLS } = await import('../server/assistant-link/mcp.js')
const { SCHEMA_URL } = await import('../scripts/assistant-link-pglite.mjs')
const { planSnapshot, PLAN_DAYS_AHEAD } = await import('../src/assistantLink/plan.js')
const { addDays } = await import('../src/recovery.js')
const { dayKey } = await import('../src/day.js')
const { switchUser } = await import('../src/utils.js')
const { ORIGIN, rig, item } = await import('./assistant-link-rig.mjs')

// ── a plan and a history, as the app keeps them ───────────────

const PLAN = Object.freeze({
  planId: 'spec_ppl', name: 'دفع سحب أرجل', startDate: '2026-12-01', durationWeeks: 6,
  weeklySchedule: [
    { name: 'Push A', exercises: [
      { name: 'Bench Press', muscle: 'Chest', sets: 4, restSeconds: 120 },
      { name: 'Machine Shoulder Press', muscle: 'Shoulders', sets: 3, repsMin: 8, repsMax: 10, repsOwn: true },
      { name: 'Triceps Pushdown', muscle: 'Triceps', sets: 3, repsMin: 6, repsMax: 8 },          // a template's range: not his
      { name: 'Plank', muscle: 'Core', sets: 2, unit: 'sec', repsMin: 30, repsMax: 45 },
    ] },
    { name: 'Pull A', exercises: [
      { name: 'Lat Pulldown', muscle: 'Back', sets: 4 },
      { name: 'Seated Cable Row', muscle: 'Back', sets: 3 },
      { name: 'Barbell Curl', muscle: 'Biceps', sets: 3 },
    ] },
    { name: 'Legs', exercises: [
      { name: 'Leg Press', muscle: 'Legs', sets: 4 },
      { name: 'Machine Hip Abduction', muscle: 'Legs', sets: 3, rotate: ['Machine Hip Abduction', 'Machine Hip Adduction'] },
    ] },
  ],
})
// Five days a week: three workouts, a rest, two workouts, a rest.
const CONFIG = Object.freeze({ daysPerWeek: 5, customPattern: [3, 2], overrides: [], restDays: [] })
const REPS = { id: 'volume', base: 12, top: 15 }
const D0 = '2026-12-22'

/** A planned session as the app saves it: the plan day reached, every row done. */
function trained(day, planIndex, { plan = PLAN, names = null, free = false } = {}) {
  const n = plan.weeklySchedule.length
  const d = plan.weeklySchedule[planIndex % n]
  const exercises = (names || d.exercises.map(x => x.name)).map(name => ({
    name, muscle: 'x', sets: [{ weight: 50, reps: 12, done: true }, { weight: 50, reps: 12, done: true }],
  }))
  const at = new Date(`${day}T18:00:00`)
  return {
    id: at.getTime(), date: at.toISOString(), duration: 60, exercises,
    ...(free ? null : { planDayName: d.name, planDayIndex: planIndex, planId: plan.planId }),
  }
}
const snap = (over = {}) => planSnapshot({ sessions: [], plan: PLAN, planIndex: 0, subs: {}, mapping: {}, repTarget: REPS, config: CONFIG, today: D0, ...over })
const brief = (s) => s.days.map(d => `${d.date.slice(5)} ${d.kind === 'rest' ? 'rest' : d.workout?.name ?? 'free'}`)
const names = (w) => w.exercises.map(x => x.name)

const keysIn = (p) => {
  const seen = { plan: new Set(Object.keys(p)), day: new Set(), workout: new Set(), exercise: new Set() }
  for (const d of p.days) {
    Object.keys(d).forEach(k => seen.day.add(k))
    if (!d.workout) continue
    Object.keys(d.workout).forEach(k => seen.workout.add(k))
    for (const ex of d.workout.exercises) Object.keys(ex).forEach(k => seen.exercise.add(k))
  }
  return seen
}
const onlyPlanKeys = (p) => {
  const seen = keysIn(p)
  for (const part of Object.keys(PLAN_KEYS)) {
    for (const k of seen[part]) assert.ok(PLAN_KEYS[part].includes(k), `${part} carries «${k}», which he did not ask to share`)
  }
}

// ── on the phone: the plan as the app works it out ────────────

test('today is a workout or a rest, with the workout\'s kind and its planned exercises, sets and target reps', () => {
  const s = snap()
  assert.equal(s.v, 1)
  assert.equal(s.today, D0)
  assert.equal(s.has_plan, true)
  assert.equal(s.days.length, PLAN_DAYS_AHEAD + 1, 'today and two weeks after it')
  assert.deepEqual(s.days.map(d => d.date), Array.from({ length: PLAN_DAYS_AHEAD + 1 }, (_, i) => addDays(D0, i)), 'a day each, none skipped')

  const today = s.days[0]
  assert.equal(today.kind, 'workout')
  assert.equal(today.done, false)
  assert.equal(today.workout.name, 'Push A')
  assert.equal(today.workout.name_ar, 'دفع A', 'the kind as Home prints it')
  assert.deepEqual(today.workout.muscles, ['Chest', 'Shoulders', 'Triceps', 'Core'])
  assert.deepEqual(today.workout.exercises.map(x => [x.name, x.sets, x.reps_min, x.reps_max, x.reps_unit]), [
    ['Bench Press', 4, 12, 15, undefined],             // his Settings target
    ['Machine Shoulder Press', 3, 8, 10, undefined],   // the range he set himself
    ['Triceps Pushdown', 3, 12, 15, undefined],        // a template's range does not beat his Settings
    ['Plank', 2, 30, 45, 'seconds'],                   // a timed one says so
  ])
  assert.equal(today.workout.exercises[0].name_ar, 'ضغط بنش بالبار')
  onlyPlanKeys(s)
})

test('the days ahead: workouts and rest days in the cycle\'s own order, each workout the plan\'s next', () => {
  assert.deepEqual(brief(snap()), [
    '12-22 Push A', '12-23 Pull A', '12-24 Legs', '12-25 rest',
    '12-26 Push A', '12-27 Pull A', '12-28 rest',
    '12-29 Legs', '12-30 Push A', '12-31 Pull A', '01-01 rest',
    '01-02 Legs', '01-03 Push A', '01-04 rest', '01-05 Pull A',
  ])
  // Three days a week: a workout, then a rest.
  assert.deepEqual(brief(snap({ config: { ...CONFIG, daysPerWeek: 3 } })).slice(0, 5), ['12-22 Push A', '12-23 rest', '12-24 Pull A', '12-25 rest', '12-26 Legs'])
  // Mid-plan: the counter says which workout is next.
  assert.deepEqual(brief(snap({ planIndex: 7 })).slice(0, 3), ['12-22 Pull A', '12-23 Legs', '12-24 Push A'])
})

test('the days ahead are the ones the app shows on the day, when he does each workout on its day', () => {
  const first = snap()
  let sessions = []
  let planIndex = 0
  for (let i = 0; i <= PLAN_DAYS_AHEAD; i++) {
    const day = addDays(D0, i)
    const now = snap({ sessions, planIndex, today: day })
    const told = first.days[i]
    assert.equal(now.days[0].kind, told.kind, `${day}: workout or rest, as told on ${D0}`)
    assert.deepEqual(now.days[0].workout ?? null, told.workout ?? null, `${day}: the same workout, exercise for exercise`)
    if (told.kind !== 'workout') continue
    // He does it: the session the app saves, on the row whose turn it is.
    sessions = [trained(day, planIndex, { names: names(told.workout) }), ...sessions]
    planIndex += 1
    const after = snap({ sessions, planIndex, today: day })
    assert.equal(after.days[0].done, true, `${day}: done once saved`)
    assert.deepEqual(after.days[0].workout, told.workout, `${day}: still the workout that was planned, not the next one`)
    assert.deepEqual(after.days.slice(1).map(d => [d.date, d.kind, d.workout?.name]), first.days.slice(i + 1).map(d => [d.date, d.kind, d.workout?.name]).concat(
      after.days.slice(first.days.length - i).map(d => [d.date, d.kind, d.workout?.name])), `${day}: doing it moves nothing that was told`)
  }
})

test('the plan as he follows it: a saved swap by its new name, and «بالتناوب» on the one whose turn it is', () => {
  // A swap he saved («دايماً» from the alternatives) shows as what he will do.
  const swapped = snap({ subs: { 'Bench Press': 1 } }).days[0].workout.exercises[0].name
  assert.notEqual(swapped, 'Bench Press')
  assert.equal(snap({ subs: { 'Bench Press': 0 } }).days[0].workout.exercises[0].name, 'Bench Press')

  // The leg days take turns between the two hip machines, starting on the first.
  const legs = snap().days.filter(d => d.workout?.name === 'Legs').map(d => d.workout.exercises[1].name)
  assert.deepEqual(legs.slice(0, 3), ['Machine Hip Abduction', 'Machine Hip Adduction', 'Machine Hip Abduction'])
  // After a leg day that did the first, the second is due — and the one after that is the first again.
  const done = [trained('2026-12-20', 2, { names: ['Leg Press', 'Machine Hip Abduction'] })]
  const next = snap({ sessions: done, planIndex: 3 }).days.filter(d => d.workout?.name === 'Legs').map(d => d.workout.exercises[1].name)
  assert.deepEqual(next.slice(0, 2), ['Machine Hip Adduction', 'Machine Hip Abduction'])
})

test('a rest he took, a free session and no plan at all are each told as they are', () => {
  // A rest day he took on a workout day: today is a rest, and its workout waits for tomorrow.
  const yesterday = [trained('2026-12-21', 0)]
  assert.equal(snap({ sessions: yesterday, planIndex: 1 }).days[0].workout.name, 'Pull A')
  const rest = snap({ sessions: yesterday, planIndex: 1, config: { ...CONFIG, restDays: [D0] } })
  assert.deepEqual(rest.days[0], { date: D0, kind: 'rest' })
  assert.equal(rest.days[1].workout.name, 'Pull A')
  assert.ok(!('done' in rest.days[0]), 'a rest day is not «done»')

  // A session with no plan day behind it: today is trained, the plan's day is still to come.
  const free = snap({ sessions: [trained(D0, 0, { free: true, names: ['Bench Press'] })] })
  assert.deepEqual(free.days[0], { date: D0, kind: 'workout', done: true, workout: null })
  assert.equal(free.days[1].workout.name, 'Push A', 'the plan did not move')

  // No plan in the app: the days are still workout or rest, with nothing planned in them.
  const none = snap({ plan: null })
  assert.equal(none.has_plan, false)
  assert.deepEqual(none.days.slice(0, 5).map(d => [d.kind, d.workout ?? null]), [['workout', null], ['workout', null], ['workout', null], ['rest', null], ['workout', null]])

  // The cycle's own rest day.
  const sessions = [trained('2026-12-21', 2), trained('2026-12-20', 1), trained('2026-12-19', 0)]
  assert.deepEqual(snap({ sessions, planIndex: 3 }).days[0], { date: D0, kind: 'rest' })
})

test('working the plan out reads his data and changes none of it, and shares nothing he did not ask for', () => {
  const deep = (o) => { Object.values(o).forEach(v => { if (v && typeof v === 'object') deep(v) }); return Object.freeze(o) }
  const sessions = deep([trained('2026-12-21', 0), trained('2026-12-20', 2)])
  const plan = deep(JSON.parse(JSON.stringify(PLAN)))
  const config = deep({ ...CONFIG, deload: { from: '2026-12-20', plannedUntil: '2026-12-27', pct: 40 }, restDays: ['2026-12-10'] })
  const before = JSON.stringify([sessions, plan, config])
  const s = planSnapshot({ sessions, plan, planIndex: 1, subs: deep({}), mapping: deep({}), repTarget: deep({ ...REPS }), config, today: D0 })
  assert.equal(JSON.stringify([sessions, plan, config]), before, 'frozen through and through, and it still worked')
  assert.deepEqual([...localStorage._d.keys()], [], 'and it stored nothing')

  onlyPlanKeys(s)
  const text = JSON.stringify(s)
  for (const word of ['weight', 'kg', 'restSeconds', 'rest_seconds', 'deload', 'pct', 'streak', 'credit', 'ticket', 'planId', 'startDate', 'duration', 'was', 'repsOwn']) {
    assert.ok(!text.includes(`"${word}"`), `«${word}» is not in what leaves the phone`)
  }
})

// ── the shape: what a plan may carry, decided in one place ────

test('the plan\'s shape drops every field it does not know, and refuses what is not a plan', () => {
  const dirty = {
    v: 1, today: D0, has_plan: true, streak: 42, restCredits: 3, owner: 'hamza', deload: { pct: 40 },
    days: [
      { date: D0, kind: 'workout', done: false, status: 'workout', notes: 'private', tickets: 2,
        workout: { name: 'Push A', name_ar: 'دفع A', muscles: ['Chest', 'Chest', 7, ''], planId: 'x', week: 3,
          exercises: [
            { name: 'Bench Press', name_ar: 'بنش برس', sets: 4, reps_min: 12, reps_max: 15, weight: 80, unit: 'kg', restSeconds: 120, lastWeight: 77.5, notes: 'x' },
            { name: 'Plank', sets: 2, reps_min: 45, reps_max: 30, reps_unit: 'sec' },
            { name: '', sets: 3 },
            { name: 'Half A Range', sets: 99, reps_min: 8 },
          ] } },
      { date: addDays(D0, 1), kind: 'rest', done: true, workout: { name: 'no' }, reason: 'paid' },
    ],
  }
  const p = cleanPlan(dirty)
  onlyPlanKeys(p)
  assert.deepEqual(p, {
    v: 1, today: D0, has_plan: true,
    days: [
      { date: D0, kind: 'workout', done: false, workout: { name: 'Push A', name_ar: 'دفع A', muscles: ['Chest'], exercises: [
        { name: 'Bench Press', name_ar: 'بنش برس', sets: 4, reps_min: 12, reps_max: 15 },
        { name: 'Plank', sets: 2, reps_min: 30, reps_max: 45, reps_unit: 'seconds' },
        { name: 'Half A Range', sets: null, reps_min: null, reps_max: null },     // not a number it can stand behind: null, not a guess
      ] } },
      { date: addDays(D0, 1), kind: 'rest' },
    ],
  })
  assert.deepEqual(cleanPlan(p), p, 'clean stays clean')
  for (const bad of [null, 'plan', {}, { v: 2, today: D0, days: p.days }, { v: 1, today: 'today', days: p.days }, { v: 1, today: D0, days: [] },
    { v: 1, today: D0, days: [{ date: D0, kind: 'maybe' }] }, { v: 1, today: D0, days: [{ date: '22/12', kind: 'rest' }] },
    { v: 1, today: D0, days: Array.from({ length: 41 }, () => ({ date: D0, kind: 'rest' })) }]) {
    assert.equal(cleanPlan(bad), null)
  }
})

// ── on the server: «اليوم حسب توقيت الرياض» ───────────────────

const at = (riyadh) => Date.parse(`${riyadh}+03:00`)

test('today is Meran\'s day in Riyadh: it turns at 03:00 there, as it does in the app', () => {
  assert.equal(appDay(at('2026-12-22T03:00:00')), '2026-12-22')
  assert.equal(appDay(at('2026-12-22T23:59:59')), '2026-12-22')
  assert.equal(appDay(at('2026-12-23T00:30:00')), '2026-12-22', 'half past midnight is still the evening\'s day')
  assert.equal(appDay(at('2026-12-23T02:59:59')), '2026-12-22')
  assert.equal(appDay(at('2026-12-23T03:00:00')), '2026-12-23')
  // The app keys a session by the same rule (src/day.js), read on a phone in Riyadh.
  const tz = process.env.TZ
  process.env.TZ = 'Asia/Riyadh'
  try {
    for (const t of ['2026-12-23T00:30:00', '2026-12-23T02:59:59', '2026-12-23T03:00:00', '2026-06-30T23:10:00', '2027-01-01T01:15:00']) {
      assert.equal(appDay(at(t)), dayKey(new Date(at(t))), t)
    }
  } finally {
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz
  }
})

test('the answer for today: as sent when it is today\'s; projected only while every day since went to plan; otherwise null — never a guess', () => {
  const plan = snap()                                    // worked out on 22 Dec: Push, Pull, Legs, rest, Push…
  const noon = (d) => at(`${d}T12:00:00`)
  const syncedAt = '2026-12-22T09:00:00+00:00'

  // The phone has sent nothing yet.
  const never = todayPlan({ plan: null, now: noon(D0) })
  assert.deepEqual([never.date, never.kind, never.done, never.workout, never.has_plan, never.plan_status, never.plan_synced_at], [D0, null, null, null, null, 'unknown', null])
  assert.match(never.note, /has not sent its plan yet/)

  // Today's own plan.
  const today = todayPlan({ plan, syncedAt, now: noon(D0) })
  assert.deepEqual([today.date, today.weekday, today.timezone, today.day_starts_at], [D0, 'Tuesday', 'Asia/Riyadh', '03:00'])
  assert.deepEqual([today.kind, today.done, today.workout.name, today.plan_status, today.plan_synced_at, today.note], ['workout', false, 'Push A', 'current', syncedAt, null])
  assert.equal(today.workout.exercises.length, 4)
  // He trains and the session reaches the server before a new plan does: done, from the session itself.
  assert.equal(todayPlan({ plan, syncedAt, sessionDays: [D0], now: noon(D0) }).done, true)

  // Next morning, the phone not opened since. Yesterday's workout was saved: today is what the app expected.
  const d1 = addDays(D0, 1)
  const went = todayPlan({ plan, syncedAt, sessionDays: [D0], now: noon(d1) })
  assert.deepEqual([went.date, went.kind, went.done, went.workout.name, went.plan_status], [d1, 'workout', false, 'Pull A', 'projected'])
  assert.match(went.note, /Worked out by the app on 2026-12-22/)
  // Yesterday's workout was not done: the app will re-plan, so nothing is claimed.
  const missed = todayPlan({ plan, syncedAt, sessionDays: [], now: noon(d1) })
  assert.deepEqual([missed.kind, missed.done, missed.workout, missed.plan_status], [null, null, null, 'unknown'])
  assert.match(missed.note, /2026-12-22 did not go the way that plan expected/)
  assert.equal(missed.has_plan, true)
  assert.equal(missed.plan_synced_at, syncedAt, 'and it says how old what it holds is')

  // A rest day in between needs nothing done; an unexpected session on it breaks the projection.
  const d4 = addDays(D0, 4)                              // 26 Dec, after the rest of the 25th
  const trainedAll = [D0, addDays(D0, 1), addDays(D0, 2)]
  const afterRest = todayPlan({ plan, sessionDays: trainedAll, now: noon(d4) })
  assert.deepEqual([afterRest.kind, afterRest.workout.name, afterRest.plan_status], ['workout', 'Push A', 'projected'])
  assert.equal(todayPlan({ plan, sessionDays: [...trainedAll, addDays(D0, 3)], now: noon(d4) }).plan_status, 'unknown', 'he trained on the rest day: the days after it moved')
  // On the rest day itself.
  const rest = todayPlan({ plan, sessionDays: trainedAll, now: noon(addDays(D0, 3)) })
  assert.deepEqual([rest.kind, rest.done, rest.workout], ['rest', null, null])

  // Past what was sent, or a phone whose day is ahead: not covered.
  assert.equal(todayPlan({ plan, sessionDays: [], now: noon(addDays(D0, 40)) }).plan_status, 'unknown')
  assert.equal(todayPlan({ plan, now: noon(addDays(D0, -1)) }).plan_status, 'unknown')
  assert.deepEqual(standing(plan, new Set(), addDays(D0, -1)), { status: 'unknown', why: 'not_covered' })

  // A plan the store holds that is not one is not answered from.
  assert.equal(todayPlan({ plan: { v: 9, days: 'x' }, now: noon(D0) }).plan_status, 'unknown')
})

test('the days ahead: seven by default, up to fourteen, in order, with each workout\'s exercises — and none when the plan is not known', () => {
  const plan = snap()
  const now = at(`${D0}T12:00:00`)
  const week = upcomingSchedule({ plan, now })
  assert.equal(week.from, '2026-12-23')
  assert.equal(week.count, 7)
  assert.deepEqual(week.days.map(d => `${d.weekday.slice(0, 3)} ${d.kind === 'rest' ? 'rest' : d.workout.name}`),
    ['Wed Pull A', 'Thu Legs', 'Fri rest', 'Sat Push A', 'Sun Pull A', 'Mon rest', 'Tue Legs'])
  assert.deepEqual(week.days[0].workout.exercises.map(x => [x.name, x.sets, x.reps_min, x.reps_max]), [['Lat Pulldown', 4, 12, 15], ['Seated Cable Row', 3, 12, 15], ['Barbell Curl', 3, 12, 15]])
  assert.equal(week.days[2].workout, null, 'a rest day has no workout')
  assert.match(week.note, /if each planned workout is done on its day/)
  assert.equal(upcomingSchedule({ plan, now, days: 14 }).count, 14)
  assert.equal(upcomingSchedule({ plan, now, days: 3 }).count, 3)
  assert.equal(upcomingSchedule({ plan, now, days: 99 }).count, 14)
  assert.ok(!JSON.stringify(week).includes('"done"'), 'a day that has not come is not done or undone')

  const unknown = upcomingSchedule({ plan, sessionDays: [], now: at(`${addDays(D0, 1)}T12:00:00`) })
  assert.deepEqual([unknown.days, unknown.count, unknown.plan_status], [[], 0, 'unknown'])
  assert.match(unknown.note, /Not guessed here/)
  assert.deepEqual(upcomingSchedule({ plan: null, now }).days, [])
})

test('energy, difficulty and notes are named on every workout and are null: the app records none, and nothing sent in their name gets through', () => {
  assert.deepEqual(NOT_RECORDED, ['energy_before', 'energy_after', 'difficulty', 'notes'])
  const w = answerWorkout({
    date: D0, energy_before: 4, energy_after: 2, difficulty: 9, notes: 'made up', mood: 5,
    exercises: [{ name: 'Bench Press', sets: [{ weight: 60, reps: 8, rpe: 9 }] }],
  })
  assert.deepEqual(w, { date: D0, exercises: [{ name: 'Bench Press', sets: [{ weight: 60, unit: 'kg', reps: 8 }] }], energy_before: null, energy_after: null, difficulty: null, notes: null })
  assert.equal(answerWorkout({ date: D0, exercises: [] }), null)
  for (const k of NOT_RECORDED) assert.ok(!SHARED_KEYS.workout.includes(k), `«${k}» is not stored: there is nothing to store`)
})

// ── the whole way: phone → store → the assistant's tools ──────

const toolNames = async (t, access) => (await t.mcp(access, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json.result.tools.map(x => x.name)

test('the tools: the two he linked with are as they were, the plan\'s two are added, and all four only read', async () => {
  const was = {
    get_latest_workout: { type: 'object', properties: {}, additionalProperties: false },
    list_workouts_since: {
      type: 'object',
      properties: {
        since: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'First day to include, YYYY-MM-DD.' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: 'Most sessions to return (default 50).' },
      },
      required: ['since'], additionalProperties: false,
    },
  }
  const reads = TOOLS.filter(x => !REQUEST_TOOLS.includes(x.name) && x.name !== 'list_change_requests')
  assert.deepEqual(reads.map(x => x.name), ['get_latest_workout', 'list_workouts_since', 'get_today_plan', 'get_upcoming_schedule', 'get_active_workout'])
  for (const x of reads) {
    if (was[x.name]) assert.deepEqual(x.inputSchema, was[x.name], `${x.name} takes what it took`)
    assert.deepEqual(x.annotations, { title: x.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
    assert.deepEqual(x.securitySchemes, [{ type: 'oauth2', scopes: ['workouts.read'] }], 'the scope he granted, and no new one')
    assert.equal(x.outputSchema.additionalProperties, undefined, 'an answer may grow: a client holding yesterday\'s schema still accepts it')
  }
  assert.equal(SCOPE, 'workouts.read')
  // Every key a workout answered with on 21 Dec is still there, required as before.
  const workout = TOOLS[0].outputSchema.properties.workouts.items
  assert.deepEqual(workout.required, ['date', 'exercises'])
  for (const k of NOT_RECORDED) assert.ok(workout.properties[k].type.includes('null'), `${k} may be null`)
  assert.deepEqual(TOOLS[0].outputSchema.required, ['workouts', 'count'])
  assert.equal(TOOLS[2].inputSchema.additionalProperties, false)
})

test('an assistant reads today\'s plan and the days ahead from what the phone sent — and «done» follows the saved session', async () => {
  const clock = { t: at(`${D0}T10:00:00`) }
  const t = await rig({ clock })
  const ph = t.phone()
  await ph.post('start', { since: null })
  const c = await t.connect((await ph.post('pair')).json.code)

  // Before the phone has sent a plan: null, and it says why.
  const none = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([none.out.date, none.out.kind, none.out.done, none.out.workout, none.out.plan_status], [D0, null, null, null, 'unknown'])
  assert.deepEqual((await t.tool(c.access, 'get_upcoming_schedule')).out.days, [])

  // The phone sends the plan (with a field nobody asked for: it is not kept).
  const sent = await ph.post('sync', { plan: { ...snap(), streak: 42, days: snap().days.map(d => ({ ...d, tickets: 3 })) } })
  assert.deepEqual(sent.json, { ok: true, count: 0, plan: true })
  const kept = (await t.store.db.query('select data from meran_link.plans')).rows[0].data
  onlyPlanKeys(kept)
  assert.ok(!JSON.stringify(kept).includes('streak') && !JSON.stringify(kept).includes('tickets'))

  const today = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([today.out.date, today.out.kind, today.out.done, today.out.workout.name, today.out.workout.name_ar, today.out.plan_status],
    [D0, 'workout', false, 'Push A', 'دفع A', 'current'])
  assert.deepEqual(today.out.workout.exercises[1], { name: 'Machine Shoulder Press', name_ar: 'ضغط أكتاف جهاز', sets: 3, reps_min: 8, reps_max: 10 })
  assert.ok(today.out.plan_synced_at)
  assert.equal(JSON.parse(today.raw.result.content[0].text).kind, 'workout', 'the answer is also there as text')

  const week = await t.tool(c.access, 'get_upcoming_schedule')
  assert.deepEqual(week.out.days.map(d => d.kind), ['workout', 'workout', 'rest', 'workout', 'workout', 'rest', 'workout'])
  assert.equal((await t.tool(c.access, 'get_upcoming_schedule', { days: 2 })).out.count, 2)
  for (const bad of [0, 15, 2.5, 'week']) {
    assert.equal((await t.tool(c.access, 'get_upcoming_schedule', { days: bad })).raw.result.isError, true, `days: ${bad}`)
  }

  // He trains: the session alone is enough for «done» (a phone that sends no plan leaves the stored one).
  const onlySession = await ph.post('sync', { upsert: [item(1, D0)] })
  assert.deepEqual(onlySession.json, { ok: true, count: 1 })
  assert.equal((await t.tool(c.access, 'get_today_plan')).out.done, true)
  assert.equal((await t.store.db.query('select count(*)::int as n from meran_link.plans')).rows[0].n, 1)

  // Past 03:00 Riyadh the next day, the phone not opened: yesterday went to plan, so today is the app's own next day.
  clock.t = at('2026-12-23T02:30:00')
  assert.equal((await t.tool(c.access, 'get_today_plan')).out.date, D0, 'half past two is still the 22nd')
  clock.t = at('2026-12-23T03:05:00')
  const next = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([next.out.date, next.out.kind, next.out.done, next.out.workout.name, next.out.plan_status], ['2026-12-23', 'workout', false, 'Pull A', 'projected'])
  // A day later still, with the 23rd not trained: nothing is claimed.
  clock.t = at('2026-12-24T12:00:00')
  const lost = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([lost.out.kind, lost.out.done, lost.out.workout, lost.out.plan_status], [null, null, null, 'unknown'])
  assert.deepEqual((await t.tool(c.access, 'get_upcoming_schedule')).out.days, [])
  // He opens the app: it re-plans and sends, and the answer is today's again.
  await ph.post('sync', { plan: snap({ sessions: [trained(D0, 0)], planIndex: 1, today: '2026-12-24' }) })
  const back = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([back.out.kind, back.out.workout.name, back.out.plan_status], ['workout', 'Pull A', 'current'])

  // Both eras of the protocol answer the new tool.
  const meta = { 'io.modelcontextprotocol/protocolVersion': MODERN }
  const modern = await t.mcp(c.access, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_today_plan', arguments: {}, _meta: meta } },
    { 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/call', 'mcp-name': 'get_today_plan' })
  assert.equal(modern.json.result.resultType, 'complete')
  assert.equal(modern.json.result.structuredContent.kind, 'workout')

  // The old tools answer as before, with the four more keys.
  const latest = (await t.tool(c.access, 'get_latest_workout')).out
  assert.deepEqual([latest.workouts, latest.count], [[{ date: D0, exercises: [{ name: 'Bench Press', sets: [{ weight: 60, unit: 'kg', reps: 8 }] }], energy_before: null, energy_after: null, difficulty: null, notes: null }], 1])
  const since = (await t.tool(c.access, 'list_workouts_since', { since: '2026-12-01' })).out
  assert.deepEqual(Object.keys(since), ['workouts', 'count', 'has_more'])
  await t.store.close()
})

// 23 Dec: «أدوات الدوت المسجلة ما زالت فقط get_latest_workout وlist_workouts_since … أضف في نتيجة get_latest_workout
// نفسها حقلي today_plan وupcoming_schedule (7 أيام) باستخدام نفس منطق الأدوات الجديدة فعلياً، لا استنتاج من سجل الحصص.
// حافظ على الحقول القديمة كما هي … تأكد من وجود البيانات في content.text وstructuredContent … لا تخترع يوم تمرين عند
// غياب أو تقادم الخطة.»
test('a client that still holds only the two tools it linked with reads today\'s plan and the next seven days from get_latest_workout itself', async () => {
  const clock = { t: at(`${D0}T10:00:00`) }
  const t = await rig({ clock })
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-21', [{ weight: 95, reps: 12 }], 'Leg Press')] })
  const c = await t.connect((await ph.post('pair')).json.code)
  // This client never asks for the list of tools again: it calls the one it has.
  const latest = async () => {
    const r = await t.mcp(c.access, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_latest_workout', arguments: {} } })
    assert.equal(r.status, 200)
    const result = r.json.result
    assert.equal(result.isError, false)
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, 'the text a client reads and the structured answer are the same answer')
    return result.structuredContent
  }
  const workout = { date: '2026-12-21', exercises: [{ name: 'Leg Press', sets: [{ weight: 95, unit: 'kg', reps: 12 }] }], energy_before: null, energy_after: null, difficulty: null, notes: null }

  // No plan from the phone yet: the session is answered as ever, and the plan says it is not known — and why.
  const before = await latest()
  assert.deepEqual(Object.keys(before), ['workouts', 'count', 'today_plan', 'upcoming_schedule', 'active_workout', 'change_requests'], 'what it had, first and unchanged; then the plan')
  assert.deepEqual([before.workouts, before.count], [[workout], 1])
  assert.deepEqual([before.today_plan.date, before.today_plan.kind, before.today_plan.done, before.today_plan.workout, before.today_plan.plan_status, before.today_plan.plan_synced_at],
    [D0, null, null, null, 'unknown', null])
  assert.match(before.today_plan.note, /has not sent its plan yet/)
  assert.deepEqual([before.upcoming_schedule.days, before.upcoming_schedule.count, before.upcoming_schedule.plan_status], [[], 0, 'unknown'])

  // The phone sends its plan: the same call now carries it — the very answers of the two plan tools.
  await ph.post('sync', { plan: snap() })
  const now = await latest()
  assert.deepEqual([now.workouts, now.count], [[workout], 1], 'the session part did not change')
  assert.deepEqual(now.today_plan, (await t.tool(c.access, 'get_today_plan')).out, 'today_plan is get_today_plan\'s answer, key for key')
  assert.deepEqual(now.upcoming_schedule, (await t.tool(c.access, 'get_upcoming_schedule', { days: 7 })).out, 'upcoming_schedule is get_upcoming_schedule\'s, seven days')
  const tp = now.today_plan
  assert.deepEqual([tp.date, tp.weekday, tp.timezone, tp.day_starts_at, tp.kind, tp.done, tp.plan_status], [D0, 'Tuesday', 'Asia/Riyadh', '03:00', 'workout', false, 'current'])
  assert.deepEqual([tp.workout.name, tp.workout.name_ar, tp.workout.muscles], ['Push A', 'دفع A', ['Chest', 'Shoulders', 'Triceps', 'Core']])
  assert.deepEqual(tp.workout.exercises.map(x => [x.name, x.sets, x.reps_min, x.reps_max, x.reps_unit]),
    [['Bench Press', 4, 12, 15, undefined], ['Machine Shoulder Press', 3, 8, 10, undefined], ['Triceps Pushdown', 3, 12, 15, undefined], ['Plank', 2, 30, 45, 'seconds']])
  assert.ok(Date.parse(tp.plan_synced_at) > 0, 'and when the phone last sent the plan')
  assert.equal(now.upcoming_schedule.count, 7)
  assert.deepEqual(now.upcoming_schedule.days.map(d => `${d.date.slice(5)} ${d.kind === 'rest' ? 'rest' : d.workout.name}`),
    ['12-23 Pull A', '12-24 Legs', '12-25 rest', '12-26 Push A', '12-27 Pull A', '12-28 rest', '12-29 Legs'])
  // The plan is the plan — not read off the sessions: the latest session is a leg day two days back, and today is still Push.
  assert.equal(now.workouts[0].exercises[0].name, 'Leg Press')
  assert.equal(tp.workout.name, 'Push A')

  // He trains today: the same call shows the new session and «done».
  await ph.post('sync', { upsert: [item(2, D0)] })
  const done = await latest()
  assert.deepEqual([done.workouts[0].date, done.today_plan.kind, done.today_plan.done, done.today_plan.workout.name], [D0, 'workout', true, 'Push A'])

  // 03:00 in Riyadh turns the day; before it, half past two is still the 22nd.
  clock.t = at('2026-12-23T02:30:00')
  assert.equal((await latest()).today_plan.date, D0)
  clock.t = at('2026-12-23T03:05:00')
  const next = (await latest()).today_plan
  assert.deepEqual([next.date, next.kind, next.done, next.workout.name, next.plan_status], ['2026-12-23', 'workout', false, 'Pull A', 'projected'])
  assert.match(next.note, /Worked out by the app on 2026-12-22/)

  // A plan gone stale — a planned workout since was not done: no workout day is made up, though sessions are right there.
  clock.t = at('2026-12-24T12:00:00')
  const stale = await latest()
  assert.equal(stale.count, 1, 'the sessions are still answered')
  assert.deepEqual([stale.today_plan.date, stale.today_plan.kind, stale.today_plan.done, stale.today_plan.workout, stale.today_plan.plan_status], ['2026-12-24', null, null, null, 'unknown'])
  assert.match(stale.today_plan.note, /2026-12-23 did not go the way that plan expected/)
  assert.ok(stale.today_plan.plan_synced_at, 'and it says how old the plan it holds is')
  assert.deepEqual([stale.upcoming_schedule.days, stale.upcoming_schedule.plan_status], [[], 'unknown'])

  // The 2026-07-28 era answers the same.
  const meta = { 'io.modelcontextprotocol/protocolVersion': MODERN }
  const modern = await t.mcp(c.access, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_latest_workout', arguments: {}, _meta: meta } },
    { 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/call', 'mcp-name': 'get_latest_workout' })
  assert.equal(modern.json.result.resultType, 'complete')
  assert.equal(modern.json.result.structuredContent.today_plan.plan_status, 'unknown')
  assert.deepEqual(JSON.parse(modern.json.result.content[0].text), modern.json.result.structuredContent)

  // list_workouts_since is as it was; the tools are still four, read-only, one scope; and nothing here writes.
  assert.deepEqual(Object.keys((await t.tool(c.access, 'list_workouts_since', { since: '2026-12-01' })).out), ['workouts', 'count', 'has_more'])
  assert.deepEqual(TOOLS.map(x => x.name).slice(0, 5), ['get_latest_workout', 'list_workouts_since', 'get_today_plan', 'get_upcoming_schedule', 'get_active_workout'])
  assert.deepEqual(TOOLS[0].inputSchema, { type: 'object', properties: {}, additionalProperties: false })
  assert.deepEqual(TOOLS[0].outputSchema.required, ['workouts', 'count'], 'a client holding the old schema is still satisfied')
  assert.deepEqual(Object.keys(TOOLS[0].outputSchema.properties), ['workouts', 'count', 'today_plan', 'upcoming_schedule', 'active_workout', 'change_requests'])
  const rows = (await t.store.db.query('select (select count(*)::int from meran_link.sessions) as sessions, (select count(*)::int from meran_link.plans) as plans')).rows[0]
  assert.deepEqual(rows, { sessions: 2, plans: 1 }, 'reading changed nothing that is stored')

  // With no session at all, the plan is still read.
  const fresh = t.phone()
  await fresh.post('start', { since: null })
  await fresh.post('sync', { plan: snap({ today: '2026-12-24' }) })
  const f = await t.connect((await fresh.post('pair')).json.code)
  const empty = (await t.tool(f.access, 'get_latest_workout')).out
  assert.deepEqual([empty.workouts, empty.count, empty.today_plan.kind, empty.today_plan.workout.name, empty.upcoming_schedule.count], [[], 0, 'workout', 'Push A', 7])
  // …and one link's plan is never another's.
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.today_plan.plan_status, 'unknown')

  // A dead token gets nothing of either part.
  await ph.post('revoke')
  assert.equal((await t.tool(c.access, 'get_latest_workout')).status, 401)
  await t.store.close()
})

test('when the store cannot answer for the plan, get_latest_workout still answers the session — and says the plan could not be read', async () => {
  // The store as it was on 21 Dec knows no plans: asking it for one fails. The sessions must not fail with it.
  const old = await readFile(new URL('./fixtures/assistant-link-schema-3.17.sql', import.meta.url), 'utf8')
  const t = await rig({ schema: old, clock: { t: at(`${D0}T10:00:00`) } })
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, D0)] })
  const c = await t.connect((await ph.post('pair')).json.code)
  const r = await t.tool(c.access, 'get_latest_workout')
  assert.equal(r.status, 200)
  assert.deepEqual([r.out.count, r.out.workouts[0].date], [1, D0])
  assert.deepEqual([r.out.today_plan.kind, r.out.today_plan.done, r.out.today_plan.workout, r.out.today_plan.plan_status, r.out.today_plan.has_plan], [null, null, null, 'unknown', null])
  assert.match(r.out.today_plan.note, /could not be read/)
  assert.deepEqual(r.out.upcoming_schedule.days, [])
  assert.match((await t.tool(c.access, 'get_today_plan')).out.note, /could not be read/)
  await t.store.close()
})

test('a plan belongs to its link: another link\'s assistant cannot read it, a plan that is not one is not kept, and ending the link removes it', async () => {
  const clock = { t: at(`${D0}T10:00:00`) }
  const t = await rig({ clock })
  const mine = t.phone(), other = t.phone()
  await mine.post('start', { since: null })
  await other.post('start', { since: null })
  await mine.post('sync', { plan: snap() })
  const theirs = await t.connect((await other.post('pair')).json.code)
  assert.equal((await t.tool(theirs.access, 'get_today_plan')).out.plan_status, 'unknown', 'the other link sees no plan: it has none')

  // Only the phone that holds the link's key can send its plan.
  const thief = t.phone(mine.id, 'x'.repeat(43))
  assert.equal((await thief.post('sync', { plan: snap({ planIndex: 1 }) })).status, 403)
  // The assistant's token is not that key.
  const me = await t.connect((await mine.post('pair')).json.code)
  assert.equal((await t.call('POST', 'link/sync', { body: { link_id: mine.id, device_key: me.access, plan: snap({ planIndex: 1 }) } })).status, 403)
  assert.equal((await t.tool(me.access, 'get_today_plan')).out.workout.name, 'Push A', 'still the plan the phone sent')
  // There is no tool that writes a plan.
  for (const name of ['set_today_plan', 'update_plan', 'mark_done', 'skip_day']) {
    assert.equal((await t.tool(me.access, name, {})).raw.error.code, -32602, `${name} is not a tool`)
  }

  // Something that is not a plan is not kept, and the good one stays.
  const junk = await mine.post('sync', { plan: { hello: 'world' } })
  assert.deepEqual(junk.json, { ok: true, count: 0 })
  assert.equal((await t.tool(me.access, 'get_today_plan')).out.workout.name, 'Push A')
  // The database refuses one that is not an object, whatever sits in front of it.
  for (const plan of ['text', 7, [1], true]) {
    const r = await t.store.rpc('ml_sync', { link_id: mine.id, device_key: mine.key, plan })
    assert.deepEqual(r, { ok: false, error: 'bad_request' })
  }
  assert.deepEqual(await t.store.rpc('ml_sync', { link_id: mine.id, device_key: mine.key, plan: { pad: 'x'.repeat(200001) } }), { ok: false, error: 'bad_request' })
  // One too large to be a plan is left out by the server in front, and the sessions it came with still go.
  const huge = { ...snap(), days: snap().days.map(d => (d.workout ? { ...d, workout: { ...d.workout, exercises: Array.from({ length: 40 }, (_, i) => ({ name: `${'Very Long Exercise Name '.repeat(3)}${i}`, name_ar: 'اسم طويل جداً '.repeat(5) + i, sets: 3, reps_min: 12, reps_max: 15, reps_unit: 'seconds' })) } } : d)) }
  const big = Array.from({ length: 3 }, () => huge.days).flat().slice(0, 40).map((d, i) => ({ ...d, date: addDays(D0, i) }))
  assert.ok(JSON.stringify(cleanPlan({ ...huge, days: big })).length > 150000, 'it is a plan in shape, only far too large')
  assert.deepEqual((await mine.post('sync', { upsert: [item(5, D0)], plan: { ...huge, days: big } })).json, { ok: true, count: 1 })
  assert.equal((await t.tool(me.access, 'get_today_plan')).out.workout.exercises.length, 4, 'and the plan the phone sent before is still the one read')

  // He ends the link: the plan goes with everything else.
  assert.equal((await mine.post('revoke')).status, 200)
  assert.equal((await t.store.db.query('select count(*)::int as n from meran_link.plans')).rows[0].n, 0)
  assert.equal((await t.tool(me.access, 'get_today_plan')).status, 401)
  await t.store.close()
})

test('a link made before the plan could be read keeps working through the upgrade: same link, same tokens, no new code — and reads the new fields', async () => {
  const old = await readFile(new URL('./fixtures/assistant-link-schema-3.17.sql', import.meta.url), 'utf8')
  assert.ok(!old.includes('meran_link.plans'), 'the fixture is the schema that was live when he linked')
  const clock = { t: at(`${D0}T10:00:00`) }
  const t = await rig({ schema: old, clock })
  const ph = t.phone()

  // 21 Dec: he links and the assistant signs in, on the old store.
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-21')] })
  const c = await t.connect((await ph.post('pair')).json.code)
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.count, 1)
  // New code in front of the old store (the moment between the two): the old tools read, the plan is «not known», nothing breaks —
  // and the phone is not told its plan was kept, so it offers it again.
  assert.deepEqual((await ph.post('sync', { upsert: [item(2, D0)], plan: snap() })).json, { ok: true, count: 2 })
  const early = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([early.status, early.out.kind, early.out.plan_status], [200, null, 'unknown'])
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.workouts[0].date, D0)

  const rowsOf = async () => (await t.store.db.query(`select
    (select count(*)::int from meran_link.links) as links, (select count(*)::int from meran_link.sessions) as sessions,
    (select count(*)::int from meran_link.grants) as grants, (select count(*)::int from meran_link.tokens) as tokens,
    (select count(*)::int from meran_link.clients) as clients, (select count(*)::int from meran_link.owner) as owner,
    (select md5(string_agg(hash, ',' order by hash)) from meran_link.tokens) as token_hashes,
    (select device_hash from meran_link.links limit 1) as device, (select key_hash from meran_link.owner) as owner_hash`)).rows[0]
  const before = await rowsOf()

  // 22 Dec: the store is upgraded in place by running schema.sql over it.
  await t.store.db.exec(await readFile(SCHEMA_URL, 'utf8'))
  assert.deepEqual(await rowsOf(), before, 'the upgrade touched no link, no session, no grant, no token and not the owner')

  // The same access token — no new pairing code, no new sign-in — reads all four tools.
  assert.deepEqual((await toolNames(t, c.access)).slice(0, 5), ['get_latest_workout', 'list_workouts_since', 'get_today_plan', 'get_upcoming_schedule', 'get_active_workout'])
  const first = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([first.out.kind, first.out.plan_status], [null, 'unknown'])
  assert.match(first.out.note, /has not sent its plan yet/)
  // A phone still on yesterday's app (it sends no plan) syncs as before.
  assert.deepEqual((await ph.post('sync', { upsert: [item(3, D0, [{ weight: 40, reps: 15 }], 'Lat Pulldown')] })).json, { ok: true, count: 3 })
  // The updated app sends the plan, and the same token reads it.
  assert.deepEqual((await ph.post('sync', { plan: snap({ sessions: [trained(D0, 0)], planIndex: 1 }) })).json, { ok: true, count: 3, plan: true })
  const now = await t.tool(c.access, 'get_today_plan')
  assert.deepEqual([now.out.kind, now.out.done, now.out.workout.name, now.out.plan_status], ['workout', true, 'Push A', 'current'])
  assert.equal((await t.tool(c.access, 'get_upcoming_schedule')).out.days[0].workout.name, 'Pull A')
  assert.deepEqual(Object.keys((await t.tool(c.access, 'get_latest_workout')).out.workouts[0]), ['date', 'exercises', 'energy_before', 'energy_after', 'difficulty', 'notes'])
  // The refresh token from before the upgrade still renews, under the same scope.
  const renewed = await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client_id } })
  assert.equal(renewed.status, 200)
  assert.equal(renewed.json.scope, 'workouts.read')
  assert.equal((await t.tool(renewed.json.access_token, 'get_today_plan')).out.workout.name, 'Push A')
  assert.deepEqual((await ph.post('status')).json.assistants.map(a => a.name), ['ChatGPT'], 'one grant, the one he gave')

  // The upgraded store is the store schema.sql builds from nothing: same functions, same tables.
  const fresh = await rig()
  const shape = async (db) => (await db.query(`
    select 'fn ' || n.nspname || '.' || p.proname as what, md5(p.prosrc) as mark from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'meran_link' or (n.nspname = 'public' and p.proname like 'ml\\_%')
    union all
    select 'col ' || table_name || '.' || column_name, data_type || ' ' || is_nullable from information_schema.columns where table_schema = 'meran_link'
    order by 1`)).rows
  assert.deepEqual(await shape(t.store.db), await shape(fresh.store.db))
  await fresh.store.close()
  await t.store.close()
})

// ── on the phone: the plan follows the sessions, one way ──────

test('on the phone: no plan is sent before he links; after, it is sent once, again only when it changes, and never written back', async () => {
  const clock = { t: Date.now() }
  const t = await rig({ clock })
  const bodies = []
  globalThis.location = { origin: ORIGIN }
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null
    const route = String(url).replace(/^\/api\/assistant\//, '')
    bodies.push({ route, body })
    const r = await t.server.handle({ method: init.method || 'GET', route, headers: {}, body })
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.body) }
  }
  localStorage.clear(); switchUser('default')
  const link = await import('../src/assistantLink/link.js')
  link.__resetForTests()
  const had = new Set(localStorage._d.keys())      // what the app itself had stored before any of this
  const today = dayKey(new Date())
  // A sync that is already running takes the new state in when it ends: wait for that.
  const sync = async () => {
    for (let i = 0; i < 200; i++) {
      const r = await link.syncNow()
      if (!r.queued) return r
      await new Promise(done => setTimeout(done, 5))
    }
    throw new Error('the sync never settled')
  }
  const inputs = (over = {}) => ({ sessions: [], plan: PLAN, planIndex: 0, subs: {}, mapping: {}, repTarget: REPS, config: CONFIG, today, ...over })
  const plansSent = () => bodies.filter(b => b.route === 'link/sync' && b.body.plan).length

  // Not linked: nothing leaves, whatever the app notes.
  link.noteSessions([], {})
  link.notePlan(inputs())
  await new Promise(r => setTimeout(r, 30))
  assert.deepEqual(bodies, [], 'no request before he links')

  // He links: the plan goes with the first sync.
  assert.equal((await link.startLink({ history: true })).ok, true)
  await sync()
  assert.equal(plansSent(), 1)
  assert.ok(link.readLink().planMark, 'and the phone remembers which plan the server holds')
  const stored = async () => (await t.store.db.query('select data from meran_link.plans')).rows[0]?.data
  assert.equal((await stored()).days[0].workout.name, 'Push A')
  assert.equal((await stored()).today, today)

  // Nothing changed: it is not sent again.
  link.notePlan(inputs())
  await sync()
  await sync()
  assert.equal(plansSent(), 1)

  // He trains: the session and the new plan go together, in one request.
  const done = trained(today, 0)
  link.noteSessions([done], {})
  link.notePlan(inputs({ sessions: [done], planIndex: 1 }))
  await sync()
  assert.equal(plansSent(), 2)
  const last = bodies.filter(b => b.route === 'link/sync').pop().body
  assert.equal(last.upsert.length, 1)
  assert.equal(last.plan.days[0].done, true)
  assert.equal((await stored()).days[1].workout.name, 'Pull A')

  // He edits «خطتي»: only the plan goes.
  const edited = { ...PLAN, weeklySchedule: PLAN.weeklySchedule.map((d, i) => (i === 1 ? { ...d, exercises: d.exercises.slice(0, 2) } : d)) }
  link.notePlan(inputs({ sessions: [done], planIndex: 1, plan: edited }))
  await sync()
  assert.equal(plansSent(), 3)
  assert.equal(bodies.filter(b => b.route === 'link/sync').pop().body.upsert.length, 0)

  // A plan that cannot be worked out never stops the sessions from going.
  link.notePlan({ get sessions() { throw new Error('broken') } })
  const more = trained(today, 1)
  more.id += 1000
  link.noteSessions([more, done], {})
  assert.equal((await sync()).ok, true)
  assert.equal(Number((await t.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n), 2)
  assert.equal(plansSent(), 3)

  // What the phone keeps of all this is the link's own key — his plan and his sessions are where they were.
  assert.deepEqual([...localStorage._d.keys()].filter(k => !had.has(k) && !k.startsWith('meran_assistant_')), [], 'nothing but the link\'s own keys was written')

  // He ends the link: nothing more is sent.
  await link.endLink()
  const n = bodies.length
  link.notePlan(inputs({ planIndex: 2 }))
  await new Promise(r => setTimeout(r, 30))
  assert.equal(bodies.length, n)
  assert.equal(await stored(), undefined, 'and the server\'s copy of the plan is gone')
  link.__resetForTests()
  await t.store.close()
})

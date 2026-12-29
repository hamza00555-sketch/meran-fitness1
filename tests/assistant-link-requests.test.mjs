// Specs for «المساعد يطلب» (29 Dec 2026).
//
// Hamza: «ابا دوت يقدر يتحكم بالتطبيق بالكامل» — and, asked what that
// covers and how it is applied: his plan («خطتي»), the weights of today's
// session, his settings and rest (reps, days a week, deload, skipping a
// plan day); NOT his saved log; and «كله بموافقتي» — every change is a
// request he sees in Meran, and nothing is applied until he approves it.
//
//   node --test tests/assistant-link-requests.test.mjs
//
// Each of those is a test here:
//   · an assistant can only FILE a request, and only with the permission
//     he gives on Meran's own page (asked for, and left ticked); a link
//     that may only read files nothing
//   · a request changes nothing by being filed; only the phone — the
//     link's device key — can say it was applied, refused or could not be
//   · what a request may say is a closed list: there is no way to ask
//     for his saved sessions, his streak or his rest days to be touched
//   · what he is shown is what would be applied, worked out from the app
//     as it stands, with its cost said the way the app says it
//   · approving applies it through the app's own functions; refusing, or
//     a request that no longer fits, applies nothing — and the assistant
//     is told which
//   · a request he answered with no network is never shown or applied twice
//   · links, tokens, sessions and plans from before are untouched
//
// The store is the real schema.sql in an in-process Postgres. All data is made up.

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

const { checkRequest, cleanRequest, cleanOutcome, REQUEST_KINDS, PLAN_OPS } = await import('../server/assistant-link/shape.js')
const { answerRequest, answerRequests, requestTtl, PROPOSE_SCOPE } = await import('../server/assistant-link/requests.js')
const { TOOLS, REQUEST_TOOLS, SCOPE } = await import('../server/assistant-link/mcp.js')
const { SCOPES } = await import('../server/assistant-link/core.js')
const { SCHEMA_URL } = await import('../scripts/assistant-link-pglite.mjs')
const { reviewRequest, applyPrep, findDay, requestLabel, PREP_KEY } = await import('../src/assistantLink/requests.js')
const { setRowSets, setRowReps, setRowRest, swapRow, addRow, removeRow, findPlanRow } = await import('../src/plan/view.js')
const { validatePlan } = await import('../src/plan/validate.js')
const { PER_USER_KEYS, switchUser } = await import('../src/utils.js')
const { ORIGIN, rig, item } = await import('./assistant-link-rig.mjs')

const at = (riyadh) => Date.parse(`${riyadh}+03:00`)
const BOTH = SCOPES.join(' ')
const REPS = { id: 'volume', base: 12, top: 15 }
const D0 = '2026-12-29'

// His plan, as the app stores one — with a row that takes turns.
const PLAN = Object.freeze({
  planId: 'spec_ppl', planName: 'دفع سحب أرجل', startDate: '2026-12-01', durationWeeks: 8,
  weeklySchedule: [
    { name: 'Push A', exercises: [
      { name: 'Bench Press', muscle: 'Chest', sets: 4, restSeconds: 120 },
      { name: 'Machine Shoulder Press', muscle: 'Shoulders', sets: 3, repsMin: 8, repsMax: 10, repsOwn: true },
      { name: 'Triceps Pushdown', muscle: 'Triceps', sets: 3 },
    ] },
    { name: 'Pull — ظهر، بايسبس', exercises: [
      { name: 'Lat Pulldown', muscle: 'Back', sets: 4 },
      { name: 'Seated Cable Row', muscle: 'Back', sets: 3 },
    ] },
    { name: 'Legs', exercises: [
      { name: 'Leg Press', muscle: 'Legs', sets: 4 },
      { name: 'Machine Hip Abduction', muscle: 'Legs', sets: 3, rotate: ['Machine Hip Abduction', 'Machine Hip Adduction'] },
    ] },
  ],
})
const CONFIG = Object.freeze({ daysPerWeek: 5, customPattern: [3, 2], overrides: [], restDays: [], lastSettingsChangeAt: null })
const ctx = (over = {}) => ({
  plan: PLAN, planIndex: 0, sessions: [], active: null, subs: {}, mapping: {}, repTarget: REPS, config: CONFIG,
  today: D0, status: 'workout', deload: { active: false }, streak: 33, suggest: () => 60, ...over,
})
const req = (kind, body) => ({ v: 1, kind, ...body })
const text = (r) => r.lines.map(l => `${l.text}${l.sub ? ` — ${l.sub}` : ''}`)
const running = (over = {}) => ({
  id: at(`${D0}T18:00:00`), date: new Date(at(`${D0}T18:00:00`)).toISOString(), planDayName: 'Push A', planDayIndex: 0,
  exercises: [
    { id: 'a', name: 'Bench Press', muscle: 'Chest', sets: [{ weight: '60', reps: '12', done: true }, { weight: '60', reps: '12', done: false }, { weight: '60', reps: '12', done: false }] },
    { id: 'b', name: 'Machine Shoulder Press', muscle: 'Shoulders', sets: [{ weight: '30', reps: '10', done: true }] },
    { id: 'c', name: 'Cable Pushdown', originalName: 'Triceps Pushdown', muscle: 'Triceps', sets: [{ weight: '20', reps: '12', done: false }] },
  ],
  ...over,
})

// ── what a request may say ────────────────────────────────────

test('a request is one of four kinds, from a closed list — and there is no way to ask for his log, his streak or his rest days', () => {
  assert.deepEqual(REQUEST_KINDS, ['plan_edit', 'new_plan', 'today_weights', 'settings'])
  assert.deepEqual(PLAN_OPS, ['set_sets', 'set_reps', 'set_rest', 'swap', 'add', 'remove', 'move'])
  // What is not a request is not one, whatever it is called.
  for (const bad of [null, 'plan_edit', {}, { v: 1 }, { v: 2, kind: 'settings', skip_day: true },
    req('delete_sessions', { ids: ['1'] }), req('edit_session', { id: '1', exercises: [] }), req('set_streak', { days: 100 }),
    req('take_rest_day', { date: D0 }), req('add_rest_credit', {}), req('wipe', {}), req('unlink', {}), req('profile', { name: 'x' })]) {
    assert.equal(cleanRequest(bad), null)
  }
  // A good one keeps only what the shape names: nothing rides along.
  const dirty = req('settings', { rep_target: { min: 8, max: 12, id: 'x' }, days_per_week: 4, skip_day: true, streak: 0, restDays: [D0], sessions: [], hf_sessions: [], note: '  ليش  ' })
  assert.deepEqual(cleanRequest(dirty), { v: 1, kind: 'settings', note: 'ليش', rep_target: { min: 8, max: 12 }, days_per_week: 4, skip_day: true })
  const edit = req('plan_edit', { changes: [{ op: 'set_sets', day: ' Push A ', exercise: 'Bench Press', sets: 5, weight: 100, done: true, delete: true }] })
  assert.deepEqual(cleanRequest(edit).changes, [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 }])
  const today = req('today_weights', { date: D0, exercises: [{ name: 'Bench Press', weight: 80.13, reps: 10, sets: 9, done: true }] })
  assert.deepEqual(cleanRequest(today).exercises, [{ name: 'Bench Press', weight: 80.25, reps: 10 }], 'kilograms to the quarter, and nothing else')
  const plan = req('new_plan', { plan: { name: 'علوي سفلي', planId: 'x', startDate: '2020-01-01', days: [{ name: 'Upper', exercises: [{ name: 'Bench Press' }, { name: 'Lat Pulldown', sets: 4, reps_min: 6, reps_max: 8, rest_seconds: 150, weight: 5 }] }] } })
  assert.deepEqual(cleanRequest(plan).plan, { name: 'علوي سفلي', days: [{ name: 'Upper', exercises: [{ name: 'Bench Press', sets: 3 }, { name: 'Lat Pulldown', sets: 4, reps_min: 6, reps_max: 8, rest_seconds: 150 }] }] })
})

test('a request out of bounds is refused whole, with words an assistant can act on', () => {
  const problems = (r) => checkRequest(r).problems || []
  assert.match(problems(req('plan_edit', { changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 7 }] }))[0], /sets must be a whole number from 1 to 6/)
  assert.match(problems(req('plan_edit', { changes: [{ op: 'set_reps', day: 'Push A', exercise: 'Bench Press', reps_min: 12, reps_max: 8 }] }))[0], /reps_min not above reps_max/)
  assert.match(problems(req('plan_edit', { changes: [{ op: 'set_rest', day: 'Push A', exercise: 'Bench Press', rest_seconds: 601 }] }))[0], /rest_seconds/)
  assert.match(problems(req('plan_edit', { changes: [{ op: 'swap', day: 'Push A', exercise: 'Bench Press', to: 'bench press' }] }))[0], /\.to is required/)
  assert.match(problems(req('plan_edit', { changes: [{ op: 'erase', day: 'Push A', exercise: 'Bench Press' }] }))[0], /op must be one of/)
  assert.match(problems(req('plan_edit', { changes: [{ op: 'remove', exercise: 'Bench Press' }] }))[0], /day is required/)
  assert.equal(problems(req('plan_edit', { changes: [] })).length, 1)
  assert.equal(problems(req('plan_edit', { changes: Array.from({ length: 31 }, () => ({ op: 'remove', day: 'A', exercise: 'B' })) })).length, 1)
  // One bad change spoils the request: it is all of it or none.
  const mixed = checkRequest(req('plan_edit', { changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 }, { op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 0 }] }))
  assert.equal(mixed.ok, false)
  assert.match(problems(req('today_weights', { date: D0, exercises: [{ name: 'Bench Press', weight: 501 }] }))[0], /kilograms/)
  assert.match(problems(req('today_weights', { date: D0, exercises: [{ name: 'Bench Press', weight: '80' }] }))[0], /kilograms/)
  assert.match(problems(req('today_weights', { date: D0, exercises: [{ name: 'Bench Press' }] }))[0], /needs a weight, reps, or both/)
  assert.match(problems(req('today_weights', { date: D0, exercises: [{ name: 'Bench Press', reps: 8 }, { name: 'bench press', reps: 9 }] }))[0], /twice/)
  assert.equal(checkRequest(req('today_weights', { exercises: [{ name: 'Bench Press', reps: 8 }] })).ok, false, 'a day is always named')
  assert.match(problems(req('settings', { rep_target: { min: 10, max: 10 } }))[0], /min below max/)
  assert.match(problems(req('settings', { days_per_week: 7 }))[0], /days_per_week must be one of 3, 4, 5, 6/)
  assert.match(problems(req('settings', { deload: { action: 'start', days: 2, percent: 40 } }))[0], /deload start needs days \(3–21\) and percent \(10–60\)/)
  assert.match(problems(req('settings', { deload: { action: 'pause' } }))[0], /"start" or "end"/)
  assert.match(problems(req('settings', {}))[0], /Nothing to change/)
  assert.match(problems(req('new_plan', { plan: { days: [{ name: 'A', exercises: [] }] } }))[0], /must hold 1 to 15 exercises/)
  assert.match(problems(req('new_plan', { plan: { days: [{ name: 'A', exercises: [{ name: 'Squat' }, { name: 'squat' }] }] } }))[0], /twice/)
  assert.equal(checkRequest(req('new_plan', { plan: { days: Array.from({ length: 8 }, () => ({ name: 'A', exercises: [{ name: 'Squat' }] })) } })).ok, false)
  assert.deepEqual(cleanOutcome({ reason: ' why ', stack: 'x', plan: {} }), { reason: 'why' })
  assert.equal(cleanOutcome({ plan: {} }), null)
})

// ── on the phone: what approving it would do ──────────────────

test('«خطتي»: each change is shown before → after, and the plan it gives is the one «خطتي» itself would write', () => {
  const r = reviewRequest(req('plan_edit', { note: 'نزيد الحجم شوي', changes: [
    { op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 },
    { op: 'set_reps', day: 'Push A', exercise: 'Triceps Pushdown', reps_min: 10, reps_max: 12 },
    { op: 'set_rest', day: 'Pull', exercise: 'Lat Pulldown', rest_seconds: 150 },
    { op: 'swap', day: 'Pull', exercise: 'Seated Cable Row', to: 'Barbell Row' },
    { op: 'add', day: 'Pull', exercise: 'Barbell Curl', sets: 2 },
    { op: 'remove', day: 'Push A', exercise: 'Machine Shoulder Press' },
    { op: 'move', day: 'Push A', exercise: 'Triceps Pushdown', position: 1 },
  ] }), ctx())
  assert.equal(r.ok, true)
  assert.deepEqual([r.kind, r.title, r.note, r.costly, r.warnings], ['plan_edit', 'تعديل على خطتك', 'نزيد الحجم شوي', false, []])
  assert.deepEqual(text(r), [
    'يوم دفع A: «ضغط بنش بالبار» — المجموعات 4 ← 5',
    'يوم دفع A: «دفع ترايسبس كيبل» — العدّات 12–15 ← 10–12',
    'يوم سحب: «سحب أمامي» — الراحة 90 ث ← 150 ث',
    'يوم سحب: يبدّل «تجديف كيبل جالس» — بـ«تجديف بار»',
    'يوم سحب: يضيف «مرجحة بار» — 2 مجموعات',
    'يوم دفع A: يشيل «ضغط أكتاف جهاز»',
    'يوم دفع A: «دفع ترايسبس كيبل» — ينتقل من المكان 2 للمكان 1',
  ])
  // The same plan, built by hand with «خطتي»'s own functions.
  let want = setRowSets(PLAN, 0, 0, 5)
  want = setRowReps(want, 0, 2, [10, 12])
  want = setRowRest(want, 1, 0, 150)
  want = swapRow(want, 1, 1, 'Barbell Row')
  want = addRow(want, 1, { name: 'Barbell Curl', sets: 2 }, { repTarget: REPS })
  want = removeRow(want, 0, 1).plan
  const moved = removeRow(want, 0, 1)
  want = { ...moved.plan, weeklySchedule: moved.plan.weeklySchedule.map((d, i) => (i ? d : { ...d, exercises: [moved.row, ...d.exercises] })) }
  assert.deepEqual(r.effects, { plan: { next: want, mode: 'edit' } })
  assert.equal(validatePlan(r.effects.plan.next), null)
  assert.equal(r.effects.plan.next.weeklySchedule[0].exercises[0].repsOwn, true, 'a range the assistant set on a row is that row\'s own')
  assert.deepEqual(JSON.parse(JSON.stringify(PLAN)), JSON.parse(JSON.stringify(ctx().plan)), 'working it out changed nothing')
  assert.equal(requestLabel(req('plan_edit', { changes: [{ op: 'remove', day: 'Push A', exercise: 'Bench Press' }] })), 'تعديل على خطتك')
})

test('«خطتي»: a request that no longer fits the plan applies nothing at all — and says why, to him and to the assistant', () => {
  const bad = (changes, over) => reviewRequest(req('plan_edit', { changes }), ctx(over))
  const good = { op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 }
  const cases = [
    [[good, { op: 'set_sets', day: 'Arms', exercise: 'Barbell Curl', sets: 3 }], /ما فيها يوم باسم «Arms»/, /no day named "Arms"/],
    [[good, { op: 'set_sets', day: 'Push A', exercise: 'Leg Press', sets: 3 }], /ما فيه «دفع أرجل جهاز»/, /"Leg Press" is not on the day "Push A"/],
    [[{ op: 'add', day: 'Push A', exercise: 'Bench Press' }], /موجود في يوم دفع A من قبل/, /already on that day/],
    [[{ op: 'add', day: 'Push A', exercise: 'Zzyzx Machine' }], /ما انعرفت عضلته/, /not in Meran's catalogue; give its muscle/],
    [[{ op: 'swap', day: 'Push A', exercise: 'Bench Press', to: 'Triceps Pushdown' }], /موجود في يوم دفع A من قبل/, /already on that day/],
    [[{ op: 'swap', day: 'Legs', exercise: 'Machine Hip Adduction', to: 'Leg Curl' }], /بالتناوب مع تمرين ثاني/, /takes turns with another exercise/],
    [[{ op: 'remove', day: 'Legs', exercise: 'Machine Hip Abduction' }], /بالتناوب/, /takes turns/],
    [[{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 4 }], /ما فيه شي يتغيّر/, /already as asked/],
  ]
  for (const [changes, ar, en] of cases) {
    const r = bad(changes)
    assert.equal(r.ok, false)
    assert.equal(r.effects, undefined, 'no effects: nothing to apply')
    assert.match(r.problem.ar, ar)
    assert.match(r.problem.en, en)
  }
  // The last exercise of a day cannot go: the day would be empty.
  const one = { ...PLAN, weeklySchedule: [{ name: 'Solo', exercises: [PLAN.weeklySchedule[0].exercises[0]] }] }
  assert.match(bad([{ op: 'remove', day: 'Solo', exercise: 'Bench Press' }], { plan: one }).problem.en, /only exercise on that day/)
  // No plan at all; two days of one name.
  assert.match(bad([good], { plan: null }).problem.en, /no plan/)
  const twins = { ...PLAN, weeklySchedule: [PLAN.weeklySchedule[0], { ...PLAN.weeklySchedule[1], name: 'Push A' }] }
  assert.match(bad([good], { plan: twins }).problem.en, /More than one plan day is named/)
  assert.equal(findDay(PLAN, 'pull'), 1, 'a day is found by the part of its name before «—» too')
  assert.equal(findDay(PLAN, 'Pull — ظهر، بايسبس'), 1)
  assert.equal(findDay(PLAN, 'Pull B'), -1)
  // An exercise named unknown to the catalogue is added when its muscle is said.
  const custom = bad([{ op: 'add', day: 'Push A', exercise: 'Zzyzx Machine', muscle: 'Chest' }])
  assert.equal(custom.ok, true)
  assert.equal(findPlanRow(custom.effects.plan.next, 0, { name: 'Zzyzx Machine' }), 3)
  // A row he swapped by a remembered swap is found by the name he does.
  const sub = { 'Bench Press': 1 }
  const viaSub = bad([{ op: 'set_sets', day: 'Push A', exercise: reviewRequest(req('today_weights', { date: D0, exercises: [{ name: 'x', reps: 1 }] }), ctx()).ok ? 'x' : 'Bench Press', sets: 6 }], { subs: sub })
  assert.equal(viaSub.ok, true)
})

test('a new plan: the days and exercises as asked, started today — and the cost to the streak said as the app says it', () => {
  const ask = req('new_plan', { note: 'أربعة أيام أنسب لجدولك', plan: { name: 'علوي سفلي', days: [
    { name: 'Upper', exercises: [{ name: 'Bench Press', sets: 4, reps_min: 6, reps_max: 8, rest_seconds: 150 }, { name: 'Lat Pulldown' }] },
    { name: 'Lower', exercises: [{ name: 'Leg Press', sets: 4 }, { name: 'Zzyzx Machine', muscle: 'Legs' }] },
  ] } })
  // His free change this month is unused: the streak is kept.
  const free = reviewRequest(ask, ctx())
  assert.equal(free.ok, true)
  assert.deepEqual(text(free), ['Upper — ضغط بنش بالبار 4×6–8 · سحب أمامي 3×12–15', 'Lower — دفع أرجل جهاز 4×12–15 · Zzyzx Machine 3×12–15'])
  assert.equal(free.costly, false)
  assert.match(free.warnings[0], /يستخدم تغييرك المجاني/)
  assert.match(free.warnings[1], /تبدأ من يومها الأول/)
  const p = free.effects.plan.next
  assert.deepEqual([free.effects.plan.mode, free.effects.plan.breakStreak], ['new', false])
  assert.deepEqual([p.planName, p.startDate, p.source, p.durationWeeks, p.weeklySchedule.map(d => d.name)], ['علوي سفلي', D0, 'assistant', 8, ['Upper', 'Lower']])
  assert.equal(validatePlan(p), null)
  const bench = p.weeklySchedule[0].exercises[0]
  assert.deepEqual([bench.name, bench.muscle, bench.sets, bench.repsMin, bench.repsMax, bench.repsOwn, bench.restSeconds], ['Bench Press', 'Chest', 4, 6, 8, true, 150])
  const pull = p.weeklySchedule[0].exercises[1]
  assert.deepEqual([pull.sets, pull.repsOwn], [3, undefined], 'no range asked: his Settings decide')
  // A switch inside thirty days of the last one ends the streak — and the sheet says so before he approves.
  const soon = reviewRequest(ask, ctx({ config: { ...CONFIG, lastSettingsChangeAt: '2026-12-20' } }))
  assert.equal(soon.costly, true)
  assert.equal(soon.effects.plan.breakStreak, true)
  assert.match(soon.warnings[0], /يكسر الستريك \(33 يوم\) ويبدأ من الصفر\. التغيير المجاني بعد 21 يوم/)
  // His first plan is a setup, not a switch.
  const first = reviewRequest(ask, ctx({ plan: null, config: { ...CONFIG, lastSettingsChangeAt: '2026-12-20' } }))
  assert.deepEqual([first.costly, first.effects.plan.breakStreak, first.warnings.length], [false, false, 1])
  // A name the catalogue does not know, with no muscle: nothing is built.
  const unknown = reviewRequest(req('new_plan', { plan: { days: [{ name: 'A', exercises: [{ name: 'Zzyzx Machine' }] }] } }), ctx())
  assert.equal(unknown.ok, false)
  assert.match(unknown.problem.en, /not in Meran's catalogue/)
})

test('today\'s weights: written on the sets not done yet — in the session running, or kept for the one he starts today', () => {
  const ask = req('today_weights', { date: D0, exercises: [{ name: 'Bench Press', weight: 80, reps: 8 }, { name: 'Triceps Pushdown', weight: 25 }, { name: 'Machine Shoulder Press', weight: 35 }, { name: 'Leg Press', weight: 200 }] })
  // A session is running.
  const live = reviewRequest(ask, ctx({ active: running() }))
  assert.equal(live.ok, true)
  assert.deepEqual(text(live), ['«ضغط بنش بالبار» — 80 كجم × 8 عدّة · مران حاط 60 كجم · 2 مجموعات باقية', '«Cable Pushdown» — 25 كجم · مران حاط 60 كجم · مجموعة باقية'], 'named as he is doing it in the session')
  assert.match(live.warnings.join(' | '), /ما تنطبق على: «ضغط أكتاف جهاز»، «دفع أرجل جهاز»/, 'one has no set left, the other is not in the session')
  assert.match(live.partial, /Applied to 2 of 4 exercises; not in today's session \(or already done\): Machine Shoulder Press, Leg Press\./)
  assert.deepEqual([live.effects.today.running, live.effects.today.date, live.effects.today.items.map(x => x.name)], [true, D0, ['Bench Press', 'Triceps Pushdown']])
  const after = applyPrep(running().exercises, live.effects.today.items, { mapping: {} })
  assert.deepEqual(after.exercises[0].sets, [{ weight: '60', reps: '12', done: true }, { weight: '80', reps: '8', done: false }, { weight: '80', reps: '8', done: false }], 'a set he did is left as he did it')
  assert.deepEqual(after.exercises[1].sets, [{ weight: '30', reps: '10', done: true }])
  assert.deepEqual(after.exercises[2].sets, [{ weight: '25', reps: '12', done: false }], 'found by the plan\'s name for a swapped exercise; reps not asked are kept')
  assert.deepEqual(after.hit, ['Bench Press', 'Triceps Pushdown'])
  // Not started yet: kept for today's plan day.
  const before = reviewRequest(ask, ctx())
  assert.equal(before.ok, true)
  assert.deepEqual([before.effects.today.running, before.effects.today.items.map(x => x.name)], [false, ['Bench Press', 'Triceps Pushdown', 'Machine Shoulder Press']])
  assert.match(before.warnings.join(' | '), /تنحط على مجموعاتك لما تبدأ تمرين اليوم/)
  // In a deload the app's own weights are lighter: the sheet says these go past it.
  const deload = reviewRequest(ask, ctx({ deload: { active: true, pct: 40 }, suggest: () => 36 }))
  assert.equal(deload.costly, true)
  assert.match(deload.warnings[0], /أنت في ديلود \(أخف بـ40٪\)/)
  assert.match(text(deload)[0], /مران حاط 36 كجم/)
  assert.equal(reviewRequest(req('today_weights', { date: D0, exercises: [{ name: 'Bench Press', reps: 8 }] }), ctx({ deload: { active: true, pct: 40 } })).costly, false, 'reps alone go past nothing')
  // Another day's request, a day already trained, nothing of it in the session: nothing is applied.
  assert.match(reviewRequest(ask, ctx({ today: '2026-12-30' })).problem.en, /was for 2026-12-29; Meran's day is now 2026-12-30/)
  assert.match(reviewRequest(ask, ctx({ status: 'completed' })).problem.en, /already done/)
  assert.match(reviewRequest(req('today_weights', { date: D0, exercises: [{ name: 'Leg Press', weight: 200 }] }), ctx({ active: running() })).problem.en, /None of those exercises is in today's session/)
  assert.match(reviewRequest(ask, ctx({ plan: null })).problem.en, /no session today/)
  assert.ok(PER_USER_KEYS.includes(PREP_KEY), 'what waits for the session is his own, and a data wipe clears it')
})

test('settings: reps, days a week, deload and skipping a day — each as the app\'s own screens would do it, with its cost', () => {
  const all = reviewRequest(req('settings', { rep_target: { min: 8, max: 12 }, days_per_week: 4, skip_day: true }), ctx())
  assert.equal(all.ok, true)
  assert.deepEqual(text(all), ['العدّات العامة — 12–15 ← 8–12', 'أيام التمرين بالأسبوع — 5 ← 4', 'يتخطى يوم دفع A — الخطة تنتقل إلى يوم سحب'])
  assert.deepEqual(all.effects.settings, { repTarget: { id: 'muscle', base: 8, top: 12 }, frequency: { daysPerWeek: 4, breakStreak: false }, skip: true })
  assert.equal(all.costly, false)
  assert.match(all.warnings.join(' | '), /يستخدم تغييرك المجاني/)
  assert.match(all.warnings.join(' | '), /الستريك يبقى يبي تمرين اليوم/)
  // A range that is no preset is his own custom one.
  assert.deepEqual(reviewRequest(req('settings', { rep_target: { min: 9, max: 11 } }), ctx()).effects.settings.repTarget, { id: 'custom', base: 9, top: 11 })
  // Days changed again inside thirty days: the streak ends, and he is told before he approves.
  const soon = reviewRequest(req('settings', { days_per_week: 3 }), ctx({ config: { ...CONFIG, lastSettingsChangeAt: '2026-12-20' } }))
  assert.deepEqual([soon.costly, soon.effects.settings.frequency], [true, { daysPerWeek: 3, breakStreak: true }])
  assert.match(soon.warnings[0], /يكسر الستريك \(33 يوم\)/)
  // Deload: start only when none runs, end only when one does.
  const start = reviewRequest(req('settings', { deload: { action: 'start', days: 7, percent: 40 } }), ctx())
  assert.deepEqual([start.effects.settings, text(start)], [{ deloadStart: { days: 7, pct: 40 } }, ['يبدأ ديلود — 7 أيام · أوزانك أخف بـ40٪']])
  assert.match(reviewRequest(req('settings', { deload: { action: 'start', days: 7, percent: 40 } }), ctx({ deload: { active: true, pct: 30 } })).problem.en, /already running/)
  assert.deepEqual(reviewRequest(req('settings', { deload: { action: 'end' } }), ctx({ deload: { active: true, pct: 30 } })).effects.settings, { deloadEnd: true })
  assert.match(reviewRequest(req('settings', { deload: { action: 'end' } }), ctx()).problem.en, /No deload is running/)
  // Asked for what is already so: nothing to do.
  assert.match(reviewRequest(req('settings', { rep_target: { min: 12, max: 15 }, days_per_week: 5 }), ctx()).problem.en, /already as asked/)
  assert.match(reviewRequest(req('settings', { skip_day: true }), ctx({ plan: null })).problem.en, /no plan/)
  // Junk from a server is not a request.
  const junk = reviewRequest({ kind: 'delete_sessions' }, ctx())
  assert.deepEqual([junk.ok, junk.kind, junk.lines], [false, null, []])
})

// ── the server: who may ask, who may answer ───────────────────

const proposer = async (t, ph, opts = {}) => t.connect((await ph.post('pair')).json.code, { scope: BOTH, allowPropose: true, ...opts })
const asked = async (t) => (await t.store.db.query('select id, status, data, result, client_id from meran_link.requests order by created_at')).rows
const EDIT = { changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 }], note: 'نزيد مجموعة' }

test('the permission to ask is his to give: asked for by the assistant AND left ticked on Meran\'s page — otherwise the link only reads', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })
  assert.deepEqual(SCOPES, ['workouts.read', 'changes.propose'])
  assert.equal(PROPOSE_SCOPE, 'changes.propose')
  assert.deepEqual((await t.call('GET', 'prm/mcp')).json.scopes_supported, SCOPES)
  assert.deepEqual((await t.call('GET', 'asm')).json.scopes_supported, SCOPES)

  // The page says what it would allow, with a tick he can take off — only when the assistant asked for it.
  const reg = await t.call('POST', 'register', { body: { client_name: 'ChatGPT', redirect_uris: ['https://chatgpt.com/connector_platform_oauth_redirect'], token_endpoint_auth_method: 'none' } })
  const q = { response_type: 'code', client_id: reg.json.client_id, redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect', state: 's', code_challenge: 'c'.repeat(43), code_challenge_method: 'S256', resource: `${ORIGIN}/mcp` }
  const withIt = (await t.call('GET', 'authorize', { query: { ...q, scope: BOTH } })).text
  assert.match(withIt, /id="propose" type="checkbox" checked/)
  assert.match(withIt, /ما ينطبق شي إلا لما توافق عليه في مران/)
  assert.match(withIt, /ما يقدر يطلب شي على سجلك المحفوظ/)
  const without = (await t.call('GET', 'authorize', { query: { ...q, scope: SCOPE } })).text
  assert.ok(!without.includes('id="propose"') && !without.includes('يقترح تغييرات'), 'an assistant that asks only to read is offered only reading')
  assert.equal((await t.call('GET', 'authorize', { query: { ...q, scope: `${BOTH} sessions.write` } })).status, 302, 'a scope this server does not have is refused')

  // Asked for and left ticked: both. Asked for and unticked: reading. Not asked for: reading, tick or no tick.
  const both = await proposer(t, ph)
  assert.equal(both.tok.json.scope, BOTH)
  const unticked = await t.connect((await ph.post('pair')).json.code, { scope: BOTH, allowPropose: false, name: 'B' })
  assert.equal(unticked.tok.json.scope, SCOPE)
  const notAsked = await t.connect((await ph.post('pair')).json.code, { scope: SCOPE, allowPropose: true, name: 'C' })
  assert.equal(notAsked.tok.json.scope, SCOPE)
  const silent = await t.connect((await ph.post('pair')).json.code, { scope: '', allowPropose: true, name: 'D' })
  assert.equal(silent.tok.json.scope, SCOPE, 'an assistant that names no scope reads')

  // Only the first can file. The others are told, in words, and nothing is stored for them.
  for (const c of [unticked, notAsked, silent]) {
    const r = await t.tool(c.access, 'propose_plan_edit', EDIT)
    assert.equal(r.raw.result.isError, true)
    assert.match(r.raw.result.content[0].text, /may only read Meran.*leaves «يقترح تغييرات» ticked.*Nothing was filed/)
    assert.deepEqual([(await t.tool(c.access, 'list_change_requests')).out.can_propose, (await t.tool(c.access, 'get_latest_workout')).out.change_requests.can_propose], [false, false])
  }
  assert.equal((await asked(t)).length, 0)
  const filed = await t.tool(both.access, 'propose_plan_edit', EDIT)
  assert.equal(filed.raw.result.isError, false)
  assert.equal((await asked(t)).length, 1)
  // The database holds the line by itself: a read-only token cannot file even past the server in front of it.
  assert.deepEqual(await t.store.rpc('ml_request_new', { access_token: unticked.access, id: 'abcdefgh1', data: { v: 1 }, ttl: 600 }), { ok: false, error: 'insufficient_scope' })
  // Renewing a token keeps what was granted — no more.
  const renewed = await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: unticked.refresh, client_id: unticked.client_id } })
  assert.equal(renewed.json.scope, SCOPE)
  assert.equal((await t.tool(renewed.json.access_token, 'propose_settings', { skip_today: true })).raw.result.isError, true)
  await t.store.close()
})

test('filing a request changes nothing: it waits for the phone, and only the phone — the link\'s device key — can say how it ended', async () => {
  const clock = { t: at(`${D0}T18:00:00`) }
  const t = await rig({ clock })
  const ph = t.phone(), other = t.phone()
  await ph.post('start', { since: null })
  await other.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-27')] })
  const c = await proposer(t, ph)
  const before = (await t.store.db.query('select (select count(*)::int from meran_link.sessions) as sessions, (select count(*)::int from meran_link.plans) as plans, (select md5(string_agg(data::text, \',\')) from meran_link.sessions) as mark')).rows[0]

  // The tools: six about requests, and the four that file one are the only ones that are not reads.
  assert.deepEqual(REQUEST_TOOLS, ['propose_plan_edit', 'propose_new_plan', 'propose_today_weights', 'propose_settings', 'withdraw_change_request'])
  for (const x of TOOLS.filter(x => REQUEST_TOOLS.includes(x.name))) {
    assert.deepEqual([x.annotations.readOnlyHint, x.annotations.destructiveHint, x.annotations.openWorldHint], [false, false, false], x.name)
    assert.deepEqual(x.securitySchemes, [{ type: 'oauth2', scopes: ['changes.propose'] }])
    assert.equal(x.inputSchema.additionalProperties, false)
    if (x.name.startsWith('propose_')) assert.match(x.description, /files a request and changes nothing by itself.*never that it is done/)
  }
  assert.ok(!TOOLS.some(x => /session|workout|log|streak|rest_day/.test(x.name) && REQUEST_TOOLS.includes(x.name)), 'no tool that asks for a change is about his log, his streak or his rest days')

  // He files a change to the plan.
  const filed = await t.tool(c.access, 'propose_plan_edit', EDIT)
  const r = filed.out.request
  assert.deepEqual([r.kind, r.status, r.summary, r.note, r.reason, r.resolved_at], ['plan_edit', 'pending', '1 change to the plan', 'نزيد مجموعة', null, null])
  assert.deepEqual(r.asked, { changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 }] })
  assert.match(r.status_meaning, /Waiting for the user to approve or refuse it in the Meran app.*nothing has changed yet/)
  assert.match(filed.out.message, /waiting for the user's approval in the Meran app.*Nothing has changed yet: do not tell him it is done/)
  assert.ok(r.created_at.endsWith('+03:00') && r.expires_at.endsWith('+03:00'))
  assert.deepEqual(JSON.parse(filed.raw.result.content[0].text), filed.out, 'as text too')
  assert.match(r.id, /^[A-Za-z0-9_-]{8,40}$/)
  // Nothing of his moved.
  assert.deepEqual((await t.store.db.query('select (select count(*)::int from meran_link.sessions) as sessions, (select count(*)::int from meran_link.plans) as plans, (select md5(string_agg(data::text, \',\')) from meran_link.sessions) as mark')).rows[0], before)

  // The assistant reads it back — as waiting — from the new tool and from the one it always had.
  const list = (await t.tool(c.access, 'list_change_requests')).out
  assert.deepEqual([list.count, list.pending, list.can_propose, list.note, list.requests[0].id, list.requests[0].status], [1, 1, true, null, r.id, 'pending'])
  const viaOld = (await t.tool(c.access, 'get_latest_workout')).out
  assert.deepEqual(Object.keys(viaOld), ['workouts', 'count', 'today_plan', 'upcoming_schedule', 'active_workout', 'change_requests'])
  assert.deepEqual([viaOld.count, viaOld.change_requests.requests[0].id, viaOld.change_requests.pending], [1, r.id, 1])

  // The assistant cannot answer its own request: settling takes the phone's key.
  for (const status of ['applied', 'rejected', 'failed']) {
    assert.equal((await t.call('POST', 'link/requests/settle', { body: { link_id: ph.id, device_key: c.access, id: r.id, status } })).status, 403)
  }
  assert.equal((await t.call('POST', 'link/requests', { body: { link_id: ph.id, device_key: c.access } })).status, 403)
  for (const name of ['approve_change_request', 'apply_change_request', 'settle_change_request', 'set_plan', 'update_plan']) {
    assert.equal((await t.tool(c.access, name, { id: r.id })).raw.error.code, -32602, `${name} is not a tool`)
  }
  // Nor can another link's phone see it or answer it.
  assert.deepEqual((await other.post('requests')).json, { ok: true, enabled: false, pending: [], recent: [] })
  assert.equal((await other.post('requests/settle', { id: r.id, status: 'applied' })).status, 404)
  assert.equal((await asked(t))[0].status, 'pending')

  // The phone fetches it — whole, with who asked.
  const pull = (await ph.post('requests')).json
  assert.deepEqual([pull.ok, pull.enabled, pull.pending.length, pull.recent.length], [true, true, 1, 0])
  assert.deepEqual([pull.pending[0].id, pull.pending[0].from, pull.pending[0].data], [r.id, 'ChatGPT', { v: 1, kind: 'plan_edit', note: 'نزيد مجموعة', changes: EDIT.changes }])

  // He approves, the app applies it, and the phone says so: the assistant reads «applied».
  assert.equal((await ph.post('requests/settle', { id: r.id, status: 'done' })).status, 400, 'only the three answers there are')
  clock.t += 60000
  assert.deepEqual((await ph.post('requests/settle', { id: r.id, status: 'applied' })).json, { ok: true })
  const done = (await t.tool(c.access, 'list_change_requests')).out.requests[0]
  assert.deepEqual([done.status, done.reason, done.expires_at], ['applied', null, null])
  assert.match(done.status_meaning, /He approved it in the app and it was applied/)
  assert.ok(done.resolved_at.endsWith('+03:00'))
  // Once answered it stays answered.
  assert.equal((await ph.post('requests/settle', { id: r.id, status: 'rejected' })).status, 404)
  assert.equal((await t.tool(c.access, 'withdraw_change_request', { id: r.id })).out.withdrawn, false)
  assert.equal((await asked(t))[0].status, 'applied')

  // Refused; and one that could not be applied, with the phone's few words why — and nothing else it might send.
  const second = (await t.tool(c.access, 'propose_settings', { rep_target: { min: 8, max: 12 }, skip_today: true })).out.request
  assert.deepEqual([second.kind, second.summary, second.asked], ['settings', 'rep target 8–12; skip today\'s plan day', { rep_target: { min: 8, max: 12 }, skip_day: true }])
  await ph.post('requests/settle', { id: second.id, status: 'rejected' })
  const third = (await t.tool(c.access, 'propose_plan_edit', { changes: [{ op: 'remove', day: 'Arms', exercise: 'Barbell Curl' }] })).out.request
  await ph.post('requests/settle', { id: third.id, status: 'failed', result: { reason: 'The plan has no day named "Arms".', plan: PLAN, sessions: [1] } })
  const three = (await t.tool(c.access, 'list_change_requests')).out.requests
  assert.deepEqual(three.map(x => [x.status, x.reason]), [['failed', 'The plan has no day named "Arms".'], ['rejected', null], ['applied', null]])
  assert.deepEqual((await asked(t))[2].result, { reason: 'The plan has no day named "Arms".' }, 'only the reason was kept')
  const settled = (await ph.post('requests')).json
  assert.deepEqual([settled.pending.length, settled.recent.map(x => x.status)], [0, ['failed', 'rejected', 'applied']])

  // He ends the link: the requests go with it.
  await t.tool(c.access, 'propose_settings', { skip_today: true })
  assert.equal((await ph.post('revoke')).status, 200)
  assert.equal((await asked(t)).length, 0)
  assert.equal((await t.tool(c.access, 'list_change_requests')).status, 401)
  await t.store.close()
})

test('each tool files what it says — today\'s weights for Meran\'s day in Riyadh, lapsing when that day turns — and a bad request files nothing', async () => {
  const clock = { t: at(`${D0}T23:30:00`) }
  const t = await rig({ clock })
  const ph = t.phone()
  await ph.post('start', { since: null })
  const c = await proposer(t, ph)
  const out = async (name, args) => (await t.tool(c.access, name, args))

  const plan = (await out('propose_new_plan', { plan: { name: 'علوي سفلي', days: [{ name: 'Upper', exercises: [{ name: 'Bench Press', sets: 4 }] }, { name: 'Lower', exercises: [{ name: 'Leg Press' }] }] }, note: 'جدولك صار أضيق' })).out.request
  assert.deepEqual([plan.kind, plan.summary], ['new_plan', 'a new plan «علوي سفلي», 2 days'])
  assert.deepEqual(plan.asked.plan.days[1], { name: 'Lower', exercises: [{ name: 'Leg Press', sets: 3 }] })

  // 23:30 on the 29th in Riyadh: «today» is the 29th, and the request lapses at 03:00.
  const w = (await out('propose_today_weights', { exercises: [{ name: 'Bench Press', weight: 82.5, reps: 8 }] })).out.request
  assert.deepEqual([w.kind, w.asked.date, w.summary], ['today_weights', D0, `weights for ${D0}: 1 exercise`])
  assert.equal(requestTtl('today_weights', clock.t), 3.5 * 3600, 'three and a half hours from 23:30: until 03:00 in Riyadh')
  assert.ok(w.expires_at.endsWith('+03:00'))
  // At 01:00 the next calendar day it is still the 29th in Meran.
  clock.t = at('2026-12-30T01:00:00')
  assert.equal((await out('propose_today_weights', { exercises: [{ name: 'Lat Pulldown', reps: 10 }] })).out.request.asked.date, D0)
  assert.equal(requestTtl('today_weights', at('2026-12-30T02:59:00')), 600, 'never so short that he cannot answer')
  assert.equal(requestTtl('plan_edit', clock.t), 3 * 86400)

  const s = (await out('propose_settings', { days_per_week: 4, deload: { action: 'start', days: 7, percent: 40 } })).out.request
  assert.deepEqual(s.asked, { days_per_week: 4, deload: { action: 'start', days: 7, percent: 40 } })
  assert.equal((await asked(t)).length, 4)

  // Out of bounds, or not a change at all: an error the assistant can read, and nothing filed.
  for (const [name, args, why] of [
    ['propose_plan_edit', { changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 60 }] }, /sets must be a whole number from 1 to 6/],
    ['propose_plan_edit', { changes: [{ op: 'delete_session', day: 'x', exercise: 'y' }] }, /op must be one of/],
    ['propose_plan_edit', {}, /changes must hold 1 to 30/],
    ['propose_new_plan', { plan: { days: [] } }, /plan\.days must hold 1 to 7/],
    ['propose_today_weights', { exercises: [{ name: 'Bench Press', weight: 9999 }] }, /kilograms/],
    ['propose_settings', {}, /Nothing to change/],
    ['propose_settings', { skip_today: false }, /Nothing to change/],
    ['propose_settings', { days_per_week: 9 }, /days_per_week must be one of/],
  ]) {
    const r = await out(name, args)
    assert.equal(r.raw.result.isError, true, `${name} ${JSON.stringify(args)}`)
    assert.match(r.raw.result.content[0].text, why)
    assert.match(r.raw.result.content[0].text, /^The request was not filed/)
  }
  assert.equal((await asked(t)).length, 4)

  // He is asked about a few things at a time: the eleventh waits its turn.
  for (let i = 0; i < 6; i++) assert.equal((await out('propose_settings', { skip_today: true })).raw.result.isError, false)
  const full = await out('propose_settings', { skip_today: true })
  assert.equal(full.raw.result.isError, true)
  assert.match(full.raw.result.content[0].text, /Ten requests are already waiting/)
  assert.equal((await asked(t)).length, 10)

  // The assistant takes one of its own back; the phone no longer sees it.
  const taken = await out('withdraw_change_request', { id: plan.id })
  assert.deepEqual([taken.out.withdrawn, taken.out.id], [true, plan.id])
  assert.equal((await ph.post('requests')).json.pending.some(x => x.id === plan.id), false)
  assert.equal((await ph.post('requests/settle', { id: plan.id, status: 'applied' })).status, 404, 'and it cannot be applied after')
  assert.equal((await out('withdraw_change_request', { id: 'nope' })).raw.result.isError, true)
  // Another assistant on the same link cannot take it back or read it.
  const second = await proposer(t, ph, { name: 'Other' })
  assert.equal((await t.tool(second.access, 'withdraw_change_request', { id: s.id })).out.withdrawn, false)
  assert.equal((await t.tool(second.access, 'list_change_requests')).out.count, 0)

  // Unanswered past its time: lapsed, and the phone can no longer apply it.
  await t.store.db.query(`update meran_link.requests set expires_at = now() - interval '1 second' where id = $1`, [w.id])
  const lapsed = (await out('list_change_requests', { limit: 30 })).out.requests.find(x => x.id === w.id)
  assert.equal(lapsed.status, 'expired')
  assert.equal((await ph.post('requests/settle', { id: w.id, status: 'applied' })).status, 404)
  assert.equal((await ph.post('requests')).json.pending.some(x => x.id === w.id), false)
  await t.store.close()
})

test('what the store keeps of a request is the shared shape — and the database refuses the rest whoever sends it', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })
  const c = await proposer(t, ph)
  await t.tool(c.access, 'propose_plan_edit', { changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5, weight: 100, sneaky: true }], note: 'x', delete_sessions: true })
  const row = (await asked(t))[0]
  assert.deepEqual(row.data, { v: 1, kind: 'plan_edit', note: 'x', changes: [{ op: 'set_sets', day: 'Push A', exercise: 'Bench Press', sets: 5 }] })
  // Straight to the database, past the server: sizes and ids are still checked, and a token that is not one gets nothing.
  for (const [p, error] of [
    [{ access_token: c.access, id: 'short', data: { v: 1 } }, 'bad_request'],
    [{ access_token: c.access, id: 'abcdefgh12', data: 'text' }, 'bad_request'],
    [{ access_token: c.access, id: 'abcdefgh12', data: { pad: 'x'.repeat(30001) } }, 'bad_request'],
    [{ access_token: c.access, id: row.id, data: { v: 1 } }, 'bad_request'],
    [{ access_token: 'nope', id: 'abcdefgh12', data: { v: 1 } }, 'invalid_token'],
    [{ access_token: c.refresh, id: 'abcdefgh12', data: { v: 1 } }, 'invalid_token'],
  ]) assert.deepEqual(await t.store.rpc('ml_request_new', p), { ok: false, error })
  assert.deepEqual(await t.store.rpc('ml_request_settle', { link_id: ph.id, device_key: ph.key, id: row.id, status: 'applied', result: 'text' }), { ok: false, error: 'bad_request' })
  assert.deepEqual(await t.store.rpc('ml_request_settle', { link_id: ph.id, device_key: 'x'.repeat(43), id: row.id, status: 'applied' }), { ok: false, error: 'denied' })
  // A row that is not a request is not answered as one.
  assert.equal(answerRequest({ id: 'abcdefgh12', status: 'pending', data: { kind: 'delete_sessions' } }), null)
  assert.equal(answerRequests({ rows: [{ id: 'x', status: 'applied', data: { v: 1, kind: 'wipe' } }], scope: BOTH }).count, 0)
  assert.match(answerRequests({ rows: [], scope: SCOPE }).note, /may only read/)
  assert.match(answerRequests({ rows: [], scope: BOTH, unavailable: true }).note, /could not be read/)
  await t.store.close()
})

test('a link made before requests keeps reading as it did — it cannot ask until he links again and allows it; nothing of his is touched by the upgrade', async () => {
  const old = await readFile(new URL('./fixtures/assistant-link-schema-3.18.sql', import.meta.url), 'utf8')
  assert.ok(old.includes('meran_link.active') && !old.includes('meran_link.requests'), 'the fixture is the schema that was live before requests')
  const t = await rig({ schema: old })
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-27')] })
  const c = await t.connect((await ph.post('pair')).json.code)          // 22 Dec: linked for reading
  // New code in front of the old store: reading works; the request tools say the link only reads; the phone's look finds nothing and breaks nothing.
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.count, 1)
  assert.equal((await t.tool(c.access, 'propose_settings', { skip_today: true })).raw.result.isError, true)
  assert.equal((await ph.post('requests')).status, 503, 'the store has no such function yet: a plain «not now», not a crash')

  const rowsOf = async () => (await t.store.db.query(`select
    (select count(*)::int from meran_link.links) as links, (select count(*)::int from meran_link.sessions) as sessions,
    (select count(*)::int from meran_link.grants) as grants, (select count(*)::int from meran_link.tokens) as tokens,
    (select count(*)::int from meran_link.owner) as owner,
    (select md5(string_agg(hash || coalesce(scope, ''), ',' order by hash)) from meran_link.tokens) as tokens_mark,
    (select md5(string_agg(session_id || updated_at::text, ',' order by session_id)) from meran_link.sessions) as sessions_mark,
    (select device_hash from meran_link.links limit 1) as device, (select key_hash from meran_link.owner) as owner_hash`)).rows[0]
  const before = await rowsOf()
  await t.store.db.exec(await readFile(SCHEMA_URL, 'utf8'))
  assert.deepEqual(await rowsOf(), before, 'the upgrade touched no link, session, grant, token (nor what each was granted) and not the owner')

  // The same token: reads as before, sees that it may not ask, and cannot.
  const again = (await t.tool(c.access, 'get_latest_workout')).out
  assert.deepEqual([again.count, again.change_requests.can_propose, again.change_requests.count], [1, false, 0])
  assert.equal((await t.tool(c.access, 'propose_settings', { skip_today: true })).raw.result.isError, true)
  assert.deepEqual((await ph.post('requests')).json, { ok: true, enabled: false, pending: [], recent: [] })
  // He links again and leaves it allowed: now it can.
  const fresh = await proposer(t, ph, { name: 'ChatGPT (new)' })
  assert.equal((await t.tool(fresh.access, 'propose_settings', { skip_today: true })).out.request.status, 'pending')
  assert.equal((await ph.post('requests')).json.enabled, true)
  assert.equal((await t.tool(c.access, 'list_change_requests')).out.count, 0, 'the old connection still sees none of it')

  // The upgraded store is the store schema.sql builds from nothing — and only the API's anonymous role may call its functions.
  const clean = await rig()
  const shape = async (db) => (await db.query(`
    select 'fn ' || n.nspname || '.' || p.proname as what, md5(p.prosrc) as mark from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'meran_link' or (n.nspname = 'public' and p.proname like 'ml\\_%')
    union all
    select 'col ' || table_name || '.' || column_name, data_type || ' ' || is_nullable from information_schema.columns where table_schema = 'meran_link'
    union all
    select 'rls ' || c.relname, c.relrowsecurity::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'meran_link' and c.relkind = 'r'
    order by 1`)).rows
  assert.deepEqual(await shape(t.store.db), await shape(clean.store.db))
  await clean.store.close()
  await t.store.close()
})

// ── on the phone: fetching, answering, and never twice ────────

test('on the phone: requests are fetched only when linked; an answer given with no network is kept, never shown or applied again, and sent when the network is back', async () => {
  delete globalThis.location; delete globalThis.window
  const t = await rig()
  const net = { online: true, bodies: [] }
  globalThis.location = { origin: ORIGIN }
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null
    const route = String(url).replace(/^\/api\/assistant\//, '')
    net.bodies.push({ route, body, online: net.online })
    if (!net.online) throw new TypeError('Failed to fetch')
    const r = await t.server.handle({ method: init.method || 'GET', route, headers: {}, body })
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.body) }
  }
  localStorage.clear(); switchUser('default')
  const link = await import('../src/assistantLink/link.js')
  link.__resetForTests()

  // Not linked: nothing is asked of any server.
  assert.deepEqual(await link.pullRequests(), { ok: false, error: 'idle' })
  assert.deepEqual(net.bodies, [])
  assert.deepEqual(link.pendingRequests(), [])

  link.noteSessions([], {})
  assert.equal((await link.startLink({ history: true })).ok, true)
  const c = await t.connect((await link.newPairCode()).code, { scope: BOTH, allowPropose: true })
  const a = (await t.tool(c.access, 'propose_plan_edit', EDIT)).out.request
  const b = (await t.tool(c.access, 'propose_settings', { skip_today: true })).out.request
  await t.store.db.query(`insert into meran_link.requests (id, link_id, client_id, data, expires_at) select 'junkjunk1', link_id, client_id, '{"v":1,"kind":"delete_sessions"}'::jsonb, now() + interval '1 day' from meran_link.requests limit 1`)

  assert.deepEqual(await link.pullRequests(), { ok: true })
  assert.deepEqual([link.getRequests().enabled, link.pendingRequests().map(r => r.id)], [true, [a.id, b.id]], 'what is not a request never reaches the app')
  assert.deepEqual(link.pendingRequests()[0], { id: a.id, data: { v: 1, kind: 'plan_edit', note: 'نزيد مجموعة', changes: EDIT.changes }, from: 'ChatGPT', created_at: link.pendingRequests()[0].created_at, expires_at: link.pendingRequests()[0].expires_at })

  // «بعدين»: it waits; the page can still open it.
  link.laterRequest(b.id)
  assert.deepEqual(link.laterIds(), [b.id])
  link.openRequest(b.id)
  assert.equal(link.getOpenRequest(), b.id)

  // He approves the first with no network: remembered at once, and gone from what waits.
  net.online = false
  await link.settleRequest(a.id, 'applied')
  assert.deepEqual(link.pendingRequests().map(r => r.id), [b.id])
  assert.equal(link.readLink().reqDone[a.id].status, 'applied')
  assert.equal((await t.tool(c.access, 'list_change_requests')).out.requests.find(r => r.id === a.id).status, 'pending', 'the server has not heard yet')
  // The app is closed and opened again, still offline, then online: the server still lists it as waiting — the app does not.
  link.__resetForTests()
  link.noteSessions([], {})
  net.online = true
  const before = net.bodies.filter(x => x.route === 'link/requests/settle' && x.online).length
  await link.pullRequests()
  await new Promise(r => setTimeout(r, 60))
  assert.equal(link.pendingRequests().some(r => r.id === a.id), false, 'never put in front of him a second time')
  assert.equal(net.bodies.filter(x => x.route === 'link/requests/settle' && x.online).length, before + 1, 'and his answer is sent, once')
  assert.equal((await t.tool(c.access, 'list_change_requests')).out.requests.find(r => r.id === a.id).status, 'applied')
  await link.pullRequests(); await link.pullRequests()
  await new Promise(r => setTimeout(r, 60))
  assert.equal(net.bodies.filter(x => x.route === 'link/requests/settle' && x.online).length, before + 1)
  assert.equal(link.readLink().reqDone[a.id], undefined, 'once the server has it, the phone forgets it')

  // A request that could not be applied goes back with its reason; one the assistant took back simply leaves.
  await link.settleRequest(b.id, 'failed', 'The plan has no day named "Arms".')
  assert.deepEqual((await t.tool(c.access, 'list_change_requests')).out.requests.find(r => r.id === b.id).reason, 'The plan has no day named "Arms".')
  const d = (await t.tool(c.access, 'propose_settings', { skip_today: true })).out.request
  await link.pullRequests()
  assert.deepEqual(link.pendingRequests().map(r => r.id), [d.id])
  await t.tool(c.access, 'withdraw_change_request', { id: d.id })
  await link.settleRequest(d.id, 'applied')          // he tapped as it was being taken back
  await link.pullRequests()
  assert.deepEqual(link.pendingRequests(), [])
  assert.equal((await t.tool(c.access, 'list_change_requests')).out.requests.find(r => r.id === d.id).status, 'withdrawn', 'what was taken back stays taken back')

  // What the phone wrote of all this is the link's own key.
  assert.deepEqual([...localStorage._d.keys()].filter(k => !k.startsWith('meran_assistant_') && k !== 'hf_current_user'), [])
  // He ends the link: nothing more is fetched.
  await link.endLink()
  assert.deepEqual(await link.pullRequests(), { ok: false, error: 'idle' })
  assert.deepEqual(link.getRequests().pending, [])
  link.__resetForTests()
  globalThis.fetch = realFetch
  delete globalThis.location; delete globalThis.window
  await t.store.close()
})

test('approved weights wait for the session he starts today, and only today', async () => {
  localStorage.clear(); switchUser('default')
  const link = await import('../src/assistantLink/link.js')
  const today = new Date(Date.now() - 3 * 3600000)
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const built = [{ id: 'a', name: 'Bench Press', sets: [{ weight: '60', reps: '12', done: false }, { weight: '60', reps: '12', done: false }] }, { id: 'b', name: 'Lat Pulldown', sets: [{ weight: '40', reps: '12', done: false }] }]
  assert.deepEqual(link.prepFor(built), built, 'nothing approved: the session is as the app built it')
  link.keepPrep(key, [{ name: 'Bench Press', weight: 80, reps: 8 }])
  const out = link.prepFor(built)
  assert.deepEqual(out[0].sets, [{ weight: '80', reps: '8', done: false }, { weight: '80', reps: '8', done: false }])
  assert.deepEqual(out[1], built[1])
  assert.deepEqual(built[0].sets[0], { weight: '60', reps: '12', done: false }, 'what the app built is not changed in place')
  // Yesterday's are not today's: they are dropped, not applied.
  link.keepPrep('2020-01-01', [{ name: 'Bench Press', weight: 999 }])
  assert.deepEqual(link.prepFor(built), built)
  assert.equal(localStorage.getItem(PREP_KEY), null)
})

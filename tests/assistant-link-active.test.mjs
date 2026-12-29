// Specs for «بدأ التمرين» (28 Dec 2026): when Hamza presses «ابدأ التمرين»
// in Meran, his linked assistant can see that he has started — so it can
// give him the day's workout.
//
//   node --test tests/assistant-link-active.test.mjs
//
// What was asked, each a test here:
//   · the phone says a session started, once, and that it ended, once —
//     saved (finished) or not (cancelled) — with no repeats, and again
//     when the network comes back
//   · the workout starts as it always did, with or without a network
//   · the assistant reads it with get_active_workout and, because its list
//     of tools does not refresh, as `active_workout` in get_latest_workout
//   · «خلي دوت يوصل له اشعار لما اخلص تمريني بس لما اسوي احفظ وانه الجلسة
//     مو لما اتراجع»: `last_finished` names the last session he saved and
//     ended — set by «احفظ وأنهِ» alone, never by a session he drops, an
//     empty one, or «متابعة», and not hidden by any of them
//   · times are Riyadh's; a start older than six hours with no word since
//     is not answered as running
//   · a link made before this keeps working: same link, same tokens, no
//     new code; his log and his link's rows are not touched
//   · nothing he did not ask to share leaves the phone, and nothing here
//     lets an assistant write
//
// The store is the real schema.sql in an in-process Postgres; the upgrade
// test starts from the schema that was live before this
// (tests/fixtures/assistant-link-schema-3.17-plan.sql). All data is made up.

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

const { cleanActive, ACTIVE_KEYS, PLAN_KEYS } = await import('../server/assistant-link/shape.js')
const { activeWorkout, lastFinished, riyadhTime, STALE_AFTER_HOURS } = await import('../server/assistant-link/active.js')
const { TOOLS, MODERN } = await import('../server/assistant-link/mcp.js')
const { SCHEMA_URL } = await import('../scripts/assistant-link-pglite.mjs')
const { sessionWorkout, activeReport, sessionKey, startedAt } = await import('../src/assistantLink/active.js')
const { switchUser } = await import('../src/utils.js')
const { ORIGIN, rig, item } = await import('./assistant-link-rig.mjs')

const at = (riyadh) => Date.parse(`${riyadh}+03:00`)
const REPS = { id: 'volume', base: 12, top: 15 }

// A session as the app builds it when «ابدأ التمرين» is pressed on a plan
// day (App.startPlannedWorkout) — with everything it carries that an
// assistant was not asked to see.
const planned = (over = {}) => ({
  id: at('2026-12-28T18:05:12'), date: new Date(at('2026-12-28T18:05:12')).toISOString(), duration: null,
  planDayName: 'Push A', planDayIndex: 6, planId: 'spec_ppl', deload: { pct: 40, from: '2026-12-26' }, name: 'عنوان خاص',
  exercises: [
    { id: 'a', muscle: 'Chest', name: 'Bench Press', rest: 120,
      sets: [{ weight: '80', reps: '12', done: false }, { weight: '80', reps: '12', done: false }, { weight: '80', reps: '12', done: false }, { weight: '80', reps: '12', done: false }] },
    { id: 'b', muscle: 'Shoulders', name: 'Machine Shoulder Press', target: { min: 8, max: 10, own: true },
      sets: [{ weight: '40', reps: '10', done: false }, { weight: '40', reps: '10', done: false }, { weight: '40', reps: '10', done: false }] },
    { id: 'c', muscle: 'Core', name: 'Plank', unit: 'sec', target: { min: 30, max: 45 }, sets: [{ weight: '', reps: '45', done: false }, { weight: '', reps: '45', done: false }] },
  ],
  ...over,
})
// The same session once saved (App.finishSession keeps its id).
const saved = (s, minutes = 62) => ({ ...s, duration: minutes, exercises: s.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) })

const onlyActiveKeys = (a) => {
  for (const k of Object.keys(a)) assert.ok(ACTIVE_KEYS.active.includes(k), `the report carries «${k}», which he did not ask to share`)
  if (!a.workout) return
  for (const k of Object.keys(a.workout)) assert.ok(ACTIVE_KEYS.workout.includes(k), `its workout carries «${k}»`)
  for (const ex of a.workout.exercises) for (const k of Object.keys(ex)) assert.ok(ACTIVE_KEYS.exercise.includes(k), `an exercise carries «${k}»`)
}

// ── what the phone says of a session that started ─────────────

test('a started session is said as it started: the plan day\'s name and kind, its exercises with sets and target reps — and nothing else', () => {
  const s = planned()
  const r = activeReport({ id: sessionKey(s), startedAt: startedAt(s), status: 'active', session: s, mapping: {}, repTarget: REPS })
  assert.deepEqual(r, {
    v: 1, id: String(s.id), started_at: '2026-12-28T15:05:12.000Z', status: 'active',
    workout: {
      name: 'Push A', name_ar: 'دفع A', muscles: ['Chest', 'Shoulders', 'Core'],
      exercises: [
        { name: 'Bench Press', name_ar: 'ضغط بنش بالبار', sets: 4, reps_min: 12, reps_max: 15 },          // his Settings target
        { name: 'Machine Shoulder Press', name_ar: 'ضغط أكتاف جهاز', sets: 3, reps_min: 8, reps_max: 10 }, // the range he set himself
        { name: 'Plank', name_ar: 'بلانك', sets: 2, reps_min: 30, reps_max: 45, reps_unit: 'seconds' },    // a timed one says so
      ],
    },
  })
  onlyActiveKeys(r)
  const text = JSON.stringify(r)
  for (const word of ['weight', '"80"', 'deload', 'pct', 'planId', 'planDayIndex', 'rest', 'done', 'عنوان خاص', 'duration']) {
    assert.ok(!text.includes(word), `«${word}» does not leave the phone`)
  }
  assert.deepEqual(ACTIVE_KEYS.workout, PLAN_KEYS.workout, 'the workout is in the plan\'s shape, which he already shares')

  // A free session («تمرين حر») starts with nothing in it: the start is still said.
  const free = { id: s.id, date: s.date, duration: null, exercises: [] }
  assert.equal(sessionWorkout(free), null)
  assert.deepEqual(activeReport({ id: sessionKey(free), startedAt: startedAt(free), status: 'active', session: free }),
    { v: 1, id: String(s.id), started_at: '2026-12-28T15:05:12.000Z', status: 'active', workout: null })
  // A session whose exercises cannot be read still started.
  const broken = { id: s.id, date: s.date, get exercises() { throw new Error('unreadable') } }
  assert.equal(activeReport({ id: sessionKey(broken), startedAt: startedAt(broken), status: 'active', session: broken }).status, 'active')
  // The end carries no workout: what he did is a saved session like any other.
  assert.deepEqual(activeReport({ id: '7', startedAt: s.date, status: 'finished', endedAt: '2026-12-28T16:07:00.000Z', session: s }),
    { v: 1, id: '7', started_at: '2026-12-28T15:05:12.000Z', status: 'finished', ended_at: '2026-12-28T16:07:00.000Z', workout: null })
  // Reading the session changed nothing of it.
  assert.deepEqual(s, planned())
})

test('the shape drops every field it does not know, and refuses what is not a session\'s start or end', () => {
  const dirty = {
    v: 1, id: 'abc', started_at: '2026-12-28T18:05:12+03:00', status: 'active', weight: 80, deload: { pct: 40 }, owner: 'hamza', ended_at: '2026-12-28T19:00:00Z',
    workout: { name: 'Push A', title: 'private', exercises: [{ name: 'Bench Press', sets: 4, reps_min: 12, reps_max: 15, weight: 80, lastWeight: 77.5, sets_done: 2 }, { name: '' }] },
  }
  const a = cleanActive(dirty)
  assert.deepEqual(a, { v: 1, id: 'abc', started_at: '2026-12-28T15:05:12.000Z', status: 'active', workout: { name: 'Push A', muscles: [], exercises: [{ name: 'Bench Press', sets: 4, reps_min: 12, reps_max: 15 }] } })
  onlyActiveKeys(a)
  assert.deepEqual(cleanActive(a), a, 'clean stays clean')
  assert.deepEqual(cleanActive({ ...dirty, status: 'cancelled' }), { v: 1, id: 'abc', started_at: '2026-12-28T15:05:12.000Z', status: 'cancelled', ended_at: '2026-12-28T19:00:00.000Z', workout: null })
  for (const bad of [null, 'active', {}, { ...dirty, v: 2 }, { ...dirty, id: '' }, { ...dirty, id: 7 }, { ...dirty, started_at: 'now' }, { ...dirty, started_at: '1999-01-01T00:00:00Z' },
    { ...dirty, status: 'paused' }, { ...dirty, status: undefined }]) {
    assert.equal(cleanActive(bad), null)
  }
})

// ── what an assistant is answered ─────────────────────────────

test('the answer: running only while the phone says so — Riyadh\'s time, Meran\'s day, and never past six hours of silence', () => {
  const s = planned()
  const started = activeReport({ id: sessionKey(s), startedAt: startedAt(s), status: 'active', session: s, repTarget: REPS })
  const reportedAt = '2026-12-28T15:05:14.210+00:00'

  // The phone has reported nothing: nothing is claimed, either way.
  const none = activeWorkout({ active: null, now: at('2026-12-28T18:30:00') })
  assert.deepEqual([none.status, none.in_progress, none.session_id, none.started_at, none.workout, none.reported_at], ['none', null, null, null, null, null])
  assert.match(none.note, /has not reported a started workout/)

  // Twenty-five minutes in.
  const now = activeWorkout({ active: started, reportedAt, now: at('2026-12-28T18:30:00') })
  assert.deepEqual([now.status, now.in_progress, now.session_id, now.started_at, now.date, now.minutes_since_start, now.ended_at, now.reported_at, now.timezone, now.day_starts_at, now.note],
    ['active', true, String(s.id), '2026-12-28T18:05:12+03:00', '2026-12-28', 25, null, '2026-12-28T18:05:14+03:00', 'Asia/Riyadh', '03:00', null])
  assert.equal(now.workout.name, 'Push A')
  assert.equal(now.workout.exercises.length, 3)

  // Meran's day turns at 03:00: a session begun at half past one belongs to the evening before.
  const late = activeWorkout({ active: { ...started, started_at: new Date(at('2026-12-29T01:30:00')).toISOString() }, now: at('2026-12-29T01:40:00') })
  assert.deepEqual([late.started_at, late.date], ['2026-12-29T01:30:00+03:00', '2026-12-28'])

  // Six hours with no word: not answered as running.
  assert.equal(STALE_AFTER_HOURS, 6)
  assert.equal(activeWorkout({ active: started, now: at('2026-12-29T00:05:00') }).status, 'active', 'one second short of six hours')
  const stale = activeWorkout({ active: started, reportedAt, now: at('2026-12-29T00:05:13') })
  assert.deepEqual([stale.status, stale.in_progress, stale.session_id, stale.started_at], ['unconfirmed', null, String(s.id), '2026-12-28T18:05:12+03:00'])
  assert.match(stale.note, /more than 6 hours ago and has not reported its end/)

  // It ended and was saved; or ended with nothing saved.
  const fin = activeWorkout({ active: { ...started, status: 'finished', ended_at: '2026-12-28T16:07:00.000Z', workout: null }, now: at('2026-12-28T19:30:00') })
  assert.deepEqual([fin.status, fin.in_progress, fin.started_at, fin.ended_at, fin.workout], ['finished', false, '2026-12-28T18:05:12+03:00', '2026-12-28T19:07:00+03:00', null])
  const can = activeWorkout({ active: { ...started, status: 'cancelled', ended_at: '2026-12-28T15:09:00.000Z' }, now: at('2026-12-28T19:30:00') })
  assert.deepEqual([can.status, can.in_progress, can.ended_at, can.workout], ['cancelled', false, '2026-12-28T18:09:00+03:00', null])
  // «last_finished»: the session he saved and ended — and only that.
  const finRow = { ...started, status: 'finished', ended_at: '2026-12-28T16:07:00.000Z', workout: null }
  const lf = { session_id: String(s.id), started_at: '2026-12-28T18:05:12+03:00', ended_at: '2026-12-28T19:07:00+03:00', date: '2026-12-28' }
  assert.deepEqual(fin.last_finished, lf, 'a finished report is itself the last finished one')
  assert.equal(none.last_finished, null)
  assert.equal(now.last_finished, null, 'a session running, none finished before it')
  assert.equal(can.last_finished, null, 'a session he dropped is not one he finished')
  assert.deepEqual(activeWorkout({ active: { ...started, id: 'next', status: 'cancelled', ended_at: '2026-12-28T17:00:00.000Z' }, finished: finRow, now: at('2026-12-28T20:30:00') }).last_finished, lf,
    'dropping a session after it does not hide the one he finished')
  assert.deepEqual(activeWorkout({ active: { ...started, id: 'next' }, finished: finRow, now: at('2026-12-28T18:30:00') }).last_finished, lf, 'nor does starting another')
  assert.deepEqual(lastFinished(finRow), lf)
  for (const notOne of [null, {}, started, { ...finRow, status: 'cancelled' }, { ...finRow, status: 'active' }]) assert.equal(lastFinished(notOne), null)
  // Days later it is still «the last one ended» — never a session made up from the clock.
  assert.equal(activeWorkout({ active: { ...started, status: 'finished', ended_at: '2026-12-28T16:07:00.000Z' }, now: at('2027-01-03T10:00:00') }).in_progress, false)

  // A phone whose clock runs ahead does not make the minutes negative; a store that could not be read says so; junk is «none».
  assert.equal(activeWorkout({ active: started, now: at('2026-12-28T18:00:00') }).minutes_since_start, 0)
  const down = activeWorkout({ active: started, unavailable: true, now: at('2026-12-28T18:30:00') })
  assert.deepEqual([down.status, down.in_progress, down.workout], ['unknown', null, null])
  assert.match(down.note, /could not be read/)
  assert.equal(activeWorkout({ active: { hello: 'world' }, now: at('2026-12-28T18:30:00') }).status, 'none')
  assert.equal(riyadhTime('not a time'), null)
})

// ── the whole way: phone → store → the assistant's tools ──────

test('an assistant reads the started session with get_active_workout — and, with the list of tools it already has, inside get_latest_workout', async () => {
  const clock = { t: at('2026-12-28T18:00:00') }
  const t = await rig({ clock })
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-26', [{ weight: 95, reps: 12 }], 'Leg Press')] })
  const c = await t.connect((await ph.post('pair')).json.code)
  const s = planned()
  const report = (status, extra = {}) => activeReport({ id: sessionKey(s), startedAt: startedAt(s), status, session: s, repTarget: REPS, ...extra })

  // Five tools, all of them reads, under the one scope he granted.
  assert.deepEqual(TOOLS.map(x => x.name).slice(0, 5), ['get_latest_workout', 'list_workouts_since', 'get_today_plan', 'get_upcoming_schedule', 'get_active_workout'])
  const tool = TOOLS[4]
  assert.deepEqual(tool.inputSchema, { type: 'object', properties: {}, additionalProperties: false })
  assert.deepEqual(tool.annotations, { title: tool.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false })
  assert.deepEqual(tool.securitySchemes, [{ type: 'oauth2', scopes: ['workouts.read'] }])

  // Before he has started anything.
  const before = await t.tool(c.access, 'get_active_workout')
  assert.deepEqual([before.status, before.out.status, before.out.in_progress, before.out.workout], [200, 'none', null, null])

  // He presses «ابدأ التمرين»: the phone says so (with a field nobody asked for, which is not kept).
  clock.t = at('2026-12-28T18:05:14')
  const sent = await ph.post('sync', { active: { ...report('active'), weight: 80, deload: { pct: 40 } } })
  assert.deepEqual(sent.json, { ok: true, count: 1, active: true })
  const kept = (await t.store.db.query('select data from meran_link.active')).rows[0].data
  onlyActiveKeys(kept)
  assert.ok(!JSON.stringify(kept).includes('deload') && !JSON.stringify(kept).includes('"weight"'))

  clock.t = at('2026-12-28T18:07:00')
  const running = await t.tool(c.access, 'get_active_workout')
  assert.deepEqual([running.out.status, running.out.in_progress, running.out.session_id, running.out.started_at, running.out.date, running.out.minutes_since_start],
    ['active', true, String(s.id), '2026-12-28T18:05:12+03:00', '2026-12-28', 2])
  assert.deepEqual(running.out.workout.exercises[1], { name: 'Machine Shoulder Press', name_ar: 'ضغط أكتاف جهاز', sets: 3, reps_min: 8, reps_max: 10 })
  assert.deepEqual(JSON.parse(running.raw.result.content[0].text), running.out, 'the answer is there as text too')
  assert.ok(running.out.reported_at.endsWith('+03:00'))

  // The client that only has the first two tools: the same answer, in the tool it has — after everything it had.
  const latest = await t.mcp(c.access, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'get_latest_workout', arguments: {} } })
  const out = latest.json.result.structuredContent
  assert.deepEqual(Object.keys(out), ['workouts', 'count', 'today_plan', 'upcoming_schedule', 'active_workout', 'change_requests'])
  assert.deepEqual(out.active_workout, running.out, 'active_workout is get_active_workout\'s answer, key for key')
  assert.deepEqual(JSON.parse(latest.json.result.content[0].text), out)
  assert.deepEqual([out.count, out.workouts[0].date, out.workouts[0].exercises[0].name], [1, '2026-12-26', 'Leg Press'], 'the saved session is answered as before')
  // It is what the phone reported — not read off the saved sessions: the latest saved one is two days old.
  assert.equal(out.today_plan.plan_status, 'unknown', 'and it does not stand in for a plan the phone has not sent')

  // Both eras of the protocol.
  const meta = { 'io.modelcontextprotocol/protocolVersion': MODERN }
  const modern = await t.mcp(c.access, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_active_workout', arguments: {}, _meta: meta } },
    { 'mcp-protocol-version': MODERN, 'mcp-method': 'tools/call', 'mcp-name': 'get_active_workout' })
  assert.equal(modern.json.result.resultType, 'complete')
  assert.equal(modern.json.result.structuredContent.status, 'active')

  // Six hours and no word from the phone: not answered as running.
  clock.t = at('2026-12-29T00:10:00')
  const silent = await t.tool(c.access, 'get_active_workout')
  assert.deepEqual([silent.out.status, silent.out.in_progress], ['unconfirmed', null])
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.active_workout.status, 'unconfirmed')

  // He finishes: the session is saved and the phone says it ended — in one request.
  clock.t = at('2026-12-28T19:08:00')
  const end = await ph.post('sync', { upsert: [item(2, '2026-12-28')], active: report('finished', { endedAt: new Date(at('2026-12-28T19:07:12')).toISOString() }) })
  assert.deepEqual(end.json, { ok: true, count: 2, active: true })
  const done = (await t.tool(c.access, 'get_latest_workout')).out
  assert.deepEqual([done.active_workout.status, done.active_workout.in_progress, done.active_workout.session_id, done.active_workout.ended_at, done.active_workout.workout],
    ['finished', false, String(s.id), '2026-12-28T19:07:12+03:00', null])
  assert.equal(done.workouts[0].date, '2026-12-28')
  assert.equal((await t.store.db.query('select count(*)::int as n from meran_link.active')).rows[0].n, 1, 'one row a link: the end replaced the start')
  const finishedOne = { session_id: String(s.id), started_at: '2026-12-28T18:05:12+03:00', ended_at: '2026-12-28T19:07:12+03:00', date: '2026-12-28' }
  assert.deepEqual(done.active_workout.last_finished, finishedOne, 'and it is the last one he saved and ended')

  // A session he drops.
  await ph.post('sync', { active: activeReport({ id: '99', startedAt: new Date(at('2026-12-28T20:00:00')).toISOString(), status: 'cancelled', endedAt: new Date(at('2026-12-28T20:02:00')).toISOString() }) })
  const dropped = (await t.tool(c.access, 'get_active_workout')).out
  assert.deepEqual([dropped.status, dropped.in_progress, dropped.session_id, dropped.ended_at], ['cancelled', false, '99', '2026-12-28T20:02:00+03:00'])
  // …is not a workout he finished: the one he did finish is still the one named, in the tool he has too.
  assert.deepEqual(dropped.last_finished, finishedOne)
  assert.match(dropped.note, /dropped, not finished/)
  assert.deepEqual((await t.tool(c.access, 'get_latest_workout')).out.active_workout.last_finished, finishedOne)
  // A session he then starts does not hide it either.
  await ph.post('sync', { active: activeReport({ id: '100', startedAt: new Date(at('2026-12-28T20:10:00')).toISOString(), status: 'active', session: s, repTarget: REPS }) })
  clock.t = at('2026-12-28T20:12:00')
  const again = (await t.tool(c.access, 'get_active_workout')).out
  assert.deepEqual([again.status, again.session_id, again.last_finished], ['active', '100', finishedOne])
  // The store keeps it apart: only a report that says 'finished' sets it.
  const kept2 = (await t.store.db.query('select data->>\'id\' as running, finished->>\'id\' as finished, finished->>\'status\' as status from meran_link.active')).rows[0]
  assert.deepEqual(kept2, { running: '100', finished: String(s.id), status: 'finished' })
  await t.store.close()
})

test('the signal belongs to its link, only the phone can send it, and ending the link removes it', async () => {
  const clock = { t: at('2026-12-28T18:06:00') }
  const t = await rig({ clock })
  const mine = t.phone(), other = t.phone()
  await mine.post('start', { since: null })
  await other.post('start', { since: null })
  const s = planned()
  const start = activeReport({ id: sessionKey(s), startedAt: startedAt(s), status: 'active', session: s, repTarget: REPS })
  await mine.post('sync', { active: start })
  const theirs = await t.connect((await other.post('pair')).json.code)
  assert.equal((await t.tool(theirs.access, 'get_active_workout')).out.status, 'none', 'another link sees no session: it has none')
  assert.equal((await t.tool(theirs.access, 'get_latest_workout')).out.active_workout.status, 'none')

  // Only the phone that holds the link's key can report for it; the assistant's token is not that key.
  const me = await t.connect((await mine.post('pair')).json.code)
  const cancel = { ...start, status: 'cancelled' }
  assert.equal((await t.phone(mine.id, 'x'.repeat(43)).post('sync', { active: cancel })).status, 403)
  assert.equal((await t.call('POST', 'link/sync', { body: { link_id: mine.id, device_key: me.access, active: cancel } })).status, 403)
  assert.equal((await t.tool(me.access, 'get_active_workout')).out.status, 'active', 'still what the phone said')
  // No tool starts, ends or changes a session.
  for (const name of ['start_workout', 'end_workout', 'set_active_workout', 'cancel_workout']) {
    assert.equal((await t.tool(me.access, name, {})).raw.error.code, -32602, `${name} is not a tool`)
  }

  // Something that is not a session's start is not kept, and what is there stays.
  assert.deepEqual((await mine.post('sync', { active: { hello: 'world' } })).json, { ok: true, count: 0 })
  assert.deepEqual((await mine.post('sync', { active: { ...start, status: 'paused' } })).json, { ok: true, count: 0 })
  assert.equal((await t.tool(me.access, 'get_active_workout')).out.status, 'active')
  // The database refuses one that is not an object, or too large, whatever sits in front of it.
  for (const active of ['text', 7, [1], true, { pad: 'x'.repeat(20001) }]) {
    assert.deepEqual(await t.store.rpc('ml_sync', { link_id: mine.id, device_key: mine.key, active }), { ok: false, error: 'bad_request' })
  }
  // A phone on last week's app (no `active` in what it sends) leaves the stored one as it is.
  assert.deepEqual((await mine.post('sync', { upsert: [item(1, '2026-12-28')] })).json, { ok: true, count: 1 })
  assert.equal((await t.tool(me.access, 'get_active_workout')).out.status, 'active')

  // He ends the link: the signal goes with everything else.
  assert.equal((await mine.post('revoke')).status, 200)
  assert.equal((await t.store.db.query('select count(*)::int as n from meran_link.active')).rows[0].n, 0)
  assert.equal((await t.tool(me.access, 'get_active_workout')).status, 401)
  await t.store.close()
})

test('a link made before the signal keeps working through the upgrade: same link, same tokens, no new code — and reads it', async () => {
  const old = await readFile(new URL('./fixtures/assistant-link-schema-3.17-plan.sql', import.meta.url), 'utf8')
  assert.ok(old.includes('meran_link.plans') && !old.includes('meran_link.active'), 'the fixture is the schema that was live before the signal')
  const clock = { t: at('2026-12-28T18:00:00') }
  const t = await rig({ schema: old, clock })
  const ph = t.phone()
  const s = planned()
  const start = activeReport({ id: sessionKey(s), startedAt: startedAt(s), status: 'active', session: s, repTarget: REPS })

  // 23 Dec: he is linked and the assistant has its tokens, on the store as it was.
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-27')] })
  const c = await t.connect((await ph.post('pair')).json.code)
  // New code in front of the store before it is upgraded: the session still syncs, the phone is not told its
  // start was kept (so it offers it again), and the assistant is answered «none» — nothing breaks.
  assert.deepEqual((await ph.post('sync', { upsert: [item(2, '2026-12-28')], active: start })).json, { ok: true, count: 2 })
  const early = await t.tool(c.access, 'get_latest_workout')
  assert.deepEqual([early.status, early.out.count, early.out.active_workout.status], [200, 1, 'none'])

  const rowsOf = async () => (await t.store.db.query(`select
    (select count(*)::int from meran_link.links) as links, (select count(*)::int from meran_link.sessions) as sessions,
    (select count(*)::int from meran_link.grants) as grants, (select count(*)::int from meran_link.tokens) as tokens,
    (select count(*)::int from meran_link.clients) as clients, (select count(*)::int from meran_link.owner) as owner,
    (select count(*)::int from meran_link.plans) as plans,
    (select md5(string_agg(hash, ',' order by hash)) from meran_link.tokens) as token_hashes,
    (select md5(string_agg(session_id || updated_at::text, ',' order by session_id)) from meran_link.sessions) as session_marks,
    (select device_hash from meran_link.links limit 1) as device, (select key_hash from meran_link.owner) as owner_hash`)).rows[0]
  const before = await rowsOf()

  // 28 Dec: the store is upgraded in place by running schema.sql over it.
  await t.store.db.exec(await readFile(SCHEMA_URL, 'utf8'))
  assert.deepEqual(await rowsOf(), before, 'the upgrade touched no link, no session, no grant, no token, no plan and not the owner')

  // The same access token reads the new key and the new tool.
  const first = await t.tool(c.access, 'get_latest_workout')
  assert.deepEqual([first.out.count, first.out.active_workout.status], [1, 'none'])
  // A phone still on the old app syncs as before.
  assert.deepEqual((await ph.post('sync', { upsert: [item(3, '2026-12-28', [{ weight: 40, reps: 15 }], 'Lat Pulldown')] })).json, { ok: true, count: 3 })
  // The updated app reports the start, and the same token reads it.
  clock.t = at('2026-12-28T18:06:00')
  assert.deepEqual((await ph.post('sync', { active: start })).json, { ok: true, count: 3, active: true })
  assert.deepEqual([(await t.tool(c.access, 'get_latest_workout')).out.active_workout.status, (await t.tool(c.access, 'get_active_workout')).out.workout.name], ['active', 'Push A'])
  // The refresh token from before the upgrade still renews, under the same scope.
  const renewed = await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client_id } })
  assert.deepEqual([renewed.status, renewed.json.scope], [200, 'workouts.read'])
  assert.equal((await t.tool(renewed.json.access_token, 'get_active_workout')).out.status, 'active')
  assert.deepEqual((await ph.post('status')).json.assistants.map(a => a.name), ['ChatGPT'], 'one grant, the one he gave')

  // The upgraded store is the store schema.sql builds from nothing.
  const fresh = await rig()
  const shape = async (db) => (await db.query(`
    select 'fn ' || n.nspname || '.' || p.proname as what, md5(p.prosrc) as mark from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'meran_link' or (n.nspname = 'public' and p.proname like 'ml\\_%')
    union all
    select 'col ' || table_name || '.' || column_name, data_type || ' ' || is_nullable from information_schema.columns where table_schema = 'meran_link'
    union all
    select 'rls ' || c.relname, c.relrowsecurity::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'meran_link' and c.relkind = 'r'
    order by 1`)).rows
  assert.deepEqual(await shape(t.store.db), await shape(fresh.store.db))
  await fresh.store.close()
  await t.store.close()
})

// ── on the phone ──────────────────────────────────────────────

/** The phone's link code against the rig's server, with a network that can be cut. */
const realFetch = globalThis.fetch
async function phoneRig(opts = {}) {
  // The store must not be started while a browser's globals from an earlier test are standing.
  delete globalThis.location
  delete globalThis.window
  globalThis.fetch = realFetch
  const t = await rig(opts)
  const net = { online: true, bodies: [], handlers: {} }
  globalThis.location = { origin: ORIGIN }
  globalThis.window = { addEventListener(type, fn) { net.handlers[type] = fn }, removeEventListener() {} }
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
  // A sync already running takes the new state in when it ends: wait for that.
  const sync = async () => {
    for (let i = 0; i < 300; i++) {
      const r = await link.syncNow()
      if (!r.queued) { await new Promise(done => setTimeout(done, 5)); if (!(await link.syncNow()).queued) return r }
      await new Promise(done => setTimeout(done, 5))
    }
    throw new Error('the sync never settled')
  }
  const reports = () => net.bodies.filter(b => b.route === 'link/sync' && b.body.active && b.online).map(b => `${b.body.active.id}:${b.body.active.status}`)
  const row = async () => (await t.store.db.query('select data from meran_link.active')).rows.map(r => r.data)
  const app = (active, sessions = []) => ({ active, sessions, mapping: {}, repTarget: REPS })
  return { t, net, link, sync, reports, row, app }
}

test('on the phone: pressing start says so once; pressing twice, reloading and logging sets say nothing more; finishing says it ended, once', async () => {
  const { t, net, link, sync, reports, row, app } = await phoneRig()
  const s = planned({ id: Date.now() - 60000, date: new Date(Date.now() - 60000).toISOString() })
  const key = String(s.id)

  // Not linked: starting a workout sends nothing anywhere.
  link.noteSessions([], {})
  link.noteActive(app(s))
  await new Promise(r => setTimeout(r, 320))
  assert.deepEqual(net.bodies, [], 'no request before he links')
  assert.equal(localStorage.getItem('meran_assistant_link'), null)

  // He links while that session is running: it is one the assistant may see.
  assert.equal((await link.startLink({ history: true })).ok, true)
  await sync()
  assert.deepEqual(reports(), [`${key}:active`])
  assert.deepEqual((await row()).map(r => [r.id, r.status, r.workout.name, r.workout.exercises.length]), [[key, 'active', 'Push A', 3]])
  assert.equal(link.readLink().active.sent, `${key}:active`)
  link.noteActive(app(null))           // (he drops it, to start clean below)
  await sync()
  assert.deepEqual(reports(), [`${key}:active`, `${key}:cancelled`])

  // «ابدأ التمرين»: said by itself, quickly, with no call from anything else.
  const s2 = planned({ id: Date.now(), date: new Date().toISOString() })
  const key2 = String(s2.id)
  const before = net.bodies.length
  link.noteActive(app(s2))
  assert.equal(net.bodies.length, before, 'starting does not wait on the network: nothing is sent in the press itself')
  await new Promise(r => setTimeout(r, 400))
  await sync()
  assert.deepEqual(reports().slice(2), [`${key2}:active`])
  const startBody = net.bodies.filter(b => b.body?.active?.id === key2)[0].body
  assert.deepEqual(Object.keys(startBody).sort(), ['active', 'device_key', 'link_id', 'remove', 'upsert'])
  onlyActiveKeys(startBody.active)

  // The press lands twice, the app reloads mid-session, he ticks sets: nothing more is said.
  link.noteActive(app(s2))
  link.noteActive(app({ ...s2 }))
  link.noteActive(app({ ...s2, exercises: s2.exercises.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, done: true })) })) }))
  await new Promise(r => setTimeout(r, 320))
  await sync(); await sync()
  link.__resetForTests()               // a reload: the module starts over, the phone's storage stays
  link.noteSessions([], {})
  link.noteActive(app(s2))
  link.startLinkRuntime()
  await sync()
  assert.deepEqual(reports().slice(2), [`${key2}:active`], 'one start, said once')

  // A double press that makes two sessions (the second replaces the first on the phone): the server holds one — the one running.
  const s3 = planned({ id: s2.id + 40, date: new Date(s2.id + 40).toISOString() })
  link.noteActive(app(s3))
  await sync()
  assert.deepEqual((await row()).map(r => [r.id, r.status]), [[String(s3.id), 'active']], 'one row: the session that is running')
  assert.deepEqual(reports().slice(3), [`${s3.id}:active`])

  // He finishes: the saved session and «it ended» go together, once.
  const done = saved(s3, 1)
  link.noteSessions([done], {})
  link.noteActive(app(null, [done]))
  await sync(); await sync()
  assert.deepEqual(reports().slice(4), [`${s3.id}:finished`])
  const last = net.bodies.filter(b => b.body?.active?.status === 'finished').pop().body
  assert.equal(last.upsert.length, 1, 'in the same request as the session itself')
  assert.equal(last.active.workout, null)
  assert.ok(Date.parse(last.active.ended_at) >= Date.parse(last.active.started_at))
  assert.deepEqual((await row()).map(r => [r.id, r.status]), [[String(s3.id), 'finished']])
  assert.equal(Number((await t.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n), 1)

  // Home again, the app reopened, another sync: the end is not said twice.
  link.noteActive(app(null, [done]))
  await sync()
  assert.deepEqual(reports().slice(4), [`${s3.id}:finished`])

  // A session he starts and drops with nothing saved: cancelled.
  const s4 = planned({ id: s3.id + 5000, date: new Date(s3.id + 5000).toISOString() })
  link.noteActive(app(s4, [done]))
  await sync()
  link.noteActive(app(null, [done]))
  await sync(); await sync()
  assert.deepEqual(reports().slice(5), [`${s4.id}:active`, `${s4.id}:cancelled`])
  assert.deepEqual((await row()).map(r => r.status), ['cancelled'])
  assert.equal((await t.store.db.query('select finished->>\'id\' as id from meran_link.active')).rows[0].id, String(s3.id), 'the one he saved is still the last finished — dropping this one did not touch it')

  // What the phone wrote of all this is the link's own key: his sessions and his running session were not touched.
  assert.deepEqual([...localStorage._d.keys()].filter(k => !k.startsWith('meran_assistant_') && k !== 'hf_current_user'), [])

  // He ends the link: a workout started afterwards is said nowhere.
  await link.endLink()
  const n = net.bodies.length
  link.noteActive(app(planned({ id: s4.id + 9000 }), [done]))
  await new Promise(r => setTimeout(r, 320))
  assert.equal(net.bodies.length, n, 'nothing is sent after he ends the link')
  assert.deepEqual(await row(), [], 'and the server holds no signal')
  link.__resetForTests()
  await t.store.close()
})

test('on the phone, with no network: the workout starts all the same, and the start — or the end — is said when the network is back', async () => {
  const { t, net, link, sync, reports, row, app } = await phoneRig()
  link.noteSessions([], {})
  assert.equal((await link.startLink({ history: true })).ok, true)
  await sync()
  link.startLinkRuntime()                                   // listens for the network coming back
  assert.equal(typeof net.handlers.online, 'function')

  // No network. He presses «ابدأ التمرين».
  net.online = false
  const s = planned({ id: Date.now(), date: new Date().toISOString() })
  assert.doesNotThrow(() => link.noteActive(app(s)), 'the press itself never fails')
  await new Promise(r => setTimeout(r, 400))
  await sync()
  assert.deepEqual(reports(), [], 'nothing reached the server')
  assert.deepEqual(await row(), [])
  assert.deepEqual([link.readLink().active.id, link.readLink().active.status, link.readLink().active.sent], [String(s.id), 'active', undefined], 'the phone remembers it still has to say so')
  assert.ok(link.readLink().lastError, 'and the link page can say the last update did not arrive')

  // The network returns: the start is said, once.
  net.online = true
  net.handlers.online()
  await sync()
  assert.deepEqual(reports(), [`${s.id}:active`])
  assert.deepEqual((await row()).map(r => [r.id, r.status]), [[String(s.id), 'active']])
  net.handlers.online()
  await sync()
  assert.deepEqual(reports(), [`${s.id}:active`], 'coming back online again repeats nothing')

  // He finishes with no network again: nothing is lost — session and end go together when it is back.
  net.online = false
  const done = saved(s, 1)
  link.noteSessions([done], {})
  link.noteActive(app(null, [done]))
  await new Promise(r => setTimeout(r, 400))
  await sync()
  assert.deepEqual((await row()).map(r => r.status), ['active'], 'the server still has the start')
  net.online = true
  net.handlers.online()
  await sync(); await sync()
  assert.deepEqual(reports(), [`${s.id}:active`, `${s.id}:finished`])
  assert.deepEqual((await row()).map(r => r.status), ['finished'])
  assert.equal(Number((await t.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n), 1)

  // A whole session with no network at all — started and dropped: only how it ended is said.
  net.online = false
  const s2 = planned({ id: s.id + 7000, date: new Date(s.id + 7000).toISOString() })
  link.noteActive(app(s2, [done]))
  await sync()
  link.noteActive(app(null, [done]))
  await sync()
  net.online = true
  net.handlers.online()
  await sync(); await sync()
  assert.deepEqual(reports().slice(2), [`${s2.id}:cancelled`])
  link.__resetForTests()
  await t.store.close()
})

test('on the phone: a link made before the signal needs nothing done to it — and a store that does not know the signal yet costs nothing', async () => {
  // The store as it was before the upgrade, and a link whose phone-side record is from then: no `active` in it.
  const old = await readFile(new URL('./fixtures/assistant-link-schema-3.17-plan.sql', import.meta.url), 'utf8')
  const { t, net, link, sync, reports, app } = await phoneRig({ schema: old })
  link.noteSessions([], {})
  assert.equal((await link.startLink({ history: true })).ok, true)
  await sync()
  const record = link.readLink()
  delete record.active
  localStorage.setItem('meran_assistant_link', JSON.stringify(record))
  const linkedAs = [record.id, record.key]

  // He starts a workout on the updated app, the store not yet upgraded: sessions still sync, and the start is
  // offered — the old store takes the request and says nothing of it, so the phone keeps it to offer again.
  const s = planned({ id: Date.now(), date: new Date().toISOString() })
  link.noteActive(app(s))
  await new Promise(r => setTimeout(r, 400))
  await sync()
  const offers = net.bodies.filter(b => b.body?.active).length
  assert.ok(offers >= 1 && offers <= 3, `offered, not hammered (${offers})`)
  assert.equal(link.readLink().active.sent, undefined)
  assert.equal(link.readLink().lastError, null, 'it is not an error: the sync went through')
  await new Promise(r => setTimeout(r, 300))
  assert.equal(net.bodies.filter(b => b.body?.active).length, offers, 'and it does not loop on a store that does not answer for it')

  // The store is upgraded. The next sync says the start; the link is the one he made — same id, same key.
  await t.store.db.exec(await readFile(SCHEMA_URL, 'utf8'))
  await sync()
  assert.equal(link.readLink().active.sent, `${s.id}:active`)
  assert.deepEqual([link.readLink().id, link.readLink().key], linkedAs, 'no new link, no new key')
  assert.deepEqual((await t.store.db.query('select data from meran_link.active')).rows.map(r => r.data.status), ['active'])
  assert.ok(reports().includes(`${s.id}:active`))
  link.__resetForTests()
  await t.store.close()
})

test('«احفظ وأنهِ» alone says he finished: a session he drops, an empty one, and «متابعة» do not — and none of them hides the one he saved', async () => {
  const { t, link, sync, app } = await phoneRig()
  link.noteSessions([], {})
  assert.equal((await link.startLink({ history: true })).ok, true)
  await sync()
  const c = await t.connect((await link.newPairCode()).code)
  // What the assistant has: the tool it linked with.
  const seen = async () => (await t.tool(c.access, 'get_latest_workout')).out.active_workout
  const t0 = Date.now() - 30 * 60000
  const mk = (n) => planned({ id: t0 + n * 60000, date: new Date(t0 + n * 60000).toISOString() })

  // He starts and backs out («إلغاء التمرين» / «تجاهل الجلسة»): no workout was finished.
  const a = mk(0)
  link.noteActive(app(a)); await sync()
  assert.deepEqual([(await seen()).status, (await seen()).last_finished], ['active', null])
  link.noteActive(app(null, [])); await sync()
  assert.deepEqual([(await seen()).status, (await seen()).in_progress, (await seen()).last_finished], ['cancelled', false, null], 'a dropped session says nothing was finished')

  // He starts, opens «إنهاء» and goes back («متابعة»): the session is the same one, still running — nothing is said.
  const b = mk(5)
  link.noteActive(app(b)); await sync()
  const calls = (await t.store.db.query('select updated_at from meran_link.active')).rows[0].updated_at
  link.noteActive(app(b)); link.noteActive(app({ ...b })); await sync(); await sync()
  assert.deepEqual([(await seen()).status, (await seen()).session_id, (await seen()).last_finished], ['active', String(b.id), null])
  assert.deepEqual((await t.store.db.query('select updated_at from meran_link.active')).rows[0].updated_at, calls, 'the server was not written to again')

  // «احفظ وأنهِ»: now — and only now — there is a finished workout.
  const done = saved(b, 3)
  link.noteSessions([done], {})
  link.noteActive(app(null, [done])); await sync(); await sync()
  const fin = await seen()
  assert.deepEqual([fin.status, fin.in_progress, fin.last_finished.session_id, fin.last_finished.date], ['finished', false, String(b.id), fin.date])
  assert.ok(Date.parse(fin.last_finished.ended_at) >= Date.parse(fin.last_finished.started_at) && fin.last_finished.ended_at.endsWith('+03:00'))
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.count, 1, 'and the saved session is there to read')
  const finished = fin.last_finished

  // After it: a session he drops, then one he ends with nothing in it («الجلسة فاضية») — neither is a finish, and the saved one stays named.
  const d = mk(12)
  link.noteActive(app(d, [done])); await sync()
  assert.deepEqual([(await seen()).status, (await seen()).last_finished], ['active', finished])
  link.noteActive(app(null, [done])); await sync(); await sync()
  assert.deepEqual([(await seen()).status, (await seen()).session_id, (await seen()).last_finished], ['cancelled', String(d.id), finished])
  const e = { ...mk(15), exercises: [] }
  link.noteActive(app(e, [done])); await sync()
  link.noteActive(app(null, [done])); await sync(); await sync()
  assert.deepEqual([(await seen()).status, (await seen()).session_id, (await seen()).last_finished], ['cancelled', String(e.id), finished])

  // A second workout he saves is then the last finished one.
  const f = mk(20)
  link.noteActive(app(f, [done])); await sync()
  const done2 = saved(f, 2)
  link.noteSessions([done2, done], {})
  link.noteActive(app(null, [done2, done])); await sync(); await sync()
  assert.equal((await seen()).last_finished.session_id, String(f.id))
  link.__resetForTests()
  await t.store.close()
})

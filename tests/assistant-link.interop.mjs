#!/usr/bin/env node
// The link's server against the official MCP client library — a client
// nobody here wrote: its own discovery (RFC 9728 / 8414), dynamic
// registration, PKCE, issuer check, streamable-HTTP transport and token
// refresh. Local only, made-up data; the store is schema.sql in an
// in-process Postgres.
//
//   npm i --no-save @modelcontextprotocol/client && node tests/assistant-link.interop.mjs
//
// The library is not a dependency of the app (nothing in the app uses
// it), so this check is run by hand and steps aside when it is missing.
// It answers «does the server speak the protocol, or only to the
// stand-in in assistant-link.e2e.mjs?» — it is still not ChatGPT.

import { randomBytes } from 'node:crypto'
import { startDevServer } from '../scripts/assistant-link-dev.mjs'

let sdk
try { sdk = await import('@modelcontextprotocol/client') } catch {
  console.log('skipped: @modelcontextprotocol/client is not installed (npm i --no-save @modelcontextprotocol/client)')
  process.exit(0)
}
const { Client, StreamableHTTPClientTransport, UnauthorizedError, LATEST_PROTOCOL_VERSION } = sdk

const CALLBACK = 'http://127.0.0.1:5399/dot/callback'
const dev = await startDevServer({ port: 5343, extraRedirects: [CALLBACK] })
const out = []
const ok = (name, cond, extra = '') => { out.push([name, !!cond, extra]); console.log(`${cond ? '✓' : '✗'} ${name}${!cond && extra ? ' — ' + extra : ''}`) }
const post = (route, body) => fetch(`${dev.origin}/api/assistant/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json().catch(() => ({}))) }))
const b64 = (n) => randomBytes(n).toString('base64url')

// The phone's part, over HTTP: a link, one made-up session, a pairing code.
const phone = { link_id: 'ml_' + b64(18), device_key: b64(32) }
await post('link/start', { ...phone, owner_key: b64(32), since: null })
await post('link/sync', { ...phone, upsert: [{ id: '1', seq: 1, data: { date: '2026-12-21', exercises: [{ name: 'Leg Press', name_ar: 'دفع أرجل', sets: [{ weight: 95, reps: 12 }, { weight: 100, reps: 10 }] }] } }] })

const mem = {}
let authUrl = null
const provider = {
  get redirectUrl() { return CALLBACK },
  get clientMetadata() { return { client_name: 'MCP SDK client (interop check)', redirect_uris: [CALLBACK], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'workouts.read changes.propose' } },
  state: () => 'sdk-state-1',
  clientInformation: () => mem.client,
  saveClientInformation: (c) => { mem.client = c },
  tokens: () => mem.tokens,
  saveTokens: (t) => { mem.tokens = t },
  redirectToAuthorization: (u) => { authUrl = u },
  saveCodeVerifier: (v) => { mem.verifier = v },
  codeVerifier: () => mem.verifier,
}

const connect = async () => {
  const client = new Client({ name: 'interop', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(`${dev.origin}/mcp`), { authProvider: provider })
  await client.connect(transport)
  return { client, transport }
}

let transport0 = null
try {
  const client = new Client({ name: 'interop', version: '1.0.0' })
  transport0 = new StreamableHTTPClientTransport(new URL(`${dev.origin}/mcp`), { authProvider: provider })
  await client.connect(transport0)
  ok('unauthenticated connect is refused', false, 'it connected with no sign-in')
} catch (e) {
  ok('the library is refused without sign-in and is sent to authorize', e instanceof UnauthorizedError && !!authUrl, String(e))
}
ok('it found the server by itself and registered (DCR)', !!mem.client?.client_id, JSON.stringify(mem.client))
const q = Object.fromEntries(authUrl.searchParams)
ok('its authorization request: code + PKCE S256 + the /mcp resource', q.response_type === 'code' && q.code_challenge_method === 'S256' && !!q.code_challenge && q.resource === `${dev.origin}/mcp`, JSON.stringify(q))
ok('the authorization endpoint is Meran\'s own page', authUrl.origin + authUrl.pathname === `${dev.origin}/api/assistant/authorize`)

// Hamza's part: the code from the app, typed on the consent page (answered here as the page's script does).
const page = await fetch(authUrl)
ok('the consent page opens for that request', page.status === 200 && (await page.text()).includes('رمز الربط'))
const pair = await post('link/pair', phone)
ok('the library asks for the scopes the server names: reading, and asking for changes', String(q.scope || '').split(' ').sort().join() === 'changes.propose,workouts.read', q.scope)
const ans = await post('authorize', { ...q, decision: 'allow', pair_code: pair.code, allow_propose: true })   // «يقترح تغييرات» left ticked
const back = new URL(ans.redirect)
ok('the answer goes back to the library\'s callback with code, state and iss', back.href.startsWith(CALLBACK) && !!back.searchParams.get('code') && back.searchParams.get('state') === 'sdk-state-1' && back.searchParams.get('iss') === dev.origin, back.href.replace(/code=[^&]+/, 'code=…'))

try {
  await transport0.finishAuth(back.searchParams)       // the library checks the issuer itself, then trades the code
  ok('the library accepted the issuer and traded the code for tokens', !!mem.tokens?.access_token && !!mem.tokens?.refresh_token, JSON.stringify(Object.keys(mem.tokens || {})))
} catch (e) { ok('the library accepted the issuer and traded the code for tokens', false, String(e)) }

try {
  const { client } = await connect()
  ok(`connected (library speaks ${LATEST_PROTOCOL_VERSION})`, true)
  const info = client.getServerVersion?.()
  ok('the server introduces itself', info?.name === 'meran-workouts', JSON.stringify(info))
  const tools = await client.listTools()
  const FILES = ['propose_plan_edit', 'propose_new_plan', 'propose_today_weights', 'propose_settings', 'withdraw_change_request']
  ok('tools/list: eleven tools — reads marked as reads, the ones that file a request not — schemas accepted by the library',
    tools.tools.map(t => t.name).join() === 'get_latest_workout,list_workouts_since,get_today_plan,get_upcoming_schedule,get_active_workout,propose_plan_edit,propose_new_plan,propose_today_weights,propose_settings,list_change_requests,withdraw_change_request'
    && tools.tools.every(t => t.annotations?.readOnlyHint === !FILES.includes(t.name) && t.annotations.destructiveHint === false), tools.tools.map(t => t.name).join())
  const latest = await client.callTool({ name: 'get_latest_workout', arguments: {} })
  ok('get_latest_workout: the session, and it passes the tool\'s own output schema', latest.structuredContent?.workouts?.[0]?.date === '2026-12-21' && latest.structuredContent.workouts[0].exercises[0].sets[0].unit === 'kg', JSON.stringify(latest.structuredContent))
  ok('get_latest_workout: energy, difficulty and notes are there and null', ['energy_before', 'energy_after', 'difficulty', 'notes'].every(k => latest.structuredContent?.workouts?.[0]?.[k] === null))
  ok('get_latest_workout with no plan yet: today_plan and upcoming_schedule are there, unknown with a note — and the library accepts them',
    latest.structuredContent?.today_plan?.kind === null && latest.structuredContent.today_plan.plan_status === 'unknown' && !!latest.structuredContent.today_plan.note && latest.structuredContent.upcoming_schedule?.count === 0, JSON.stringify(latest.structuredContent?.today_plan))

  // The plan: before the phone has sent one (every field null), and after — both against the tools' own output schemas.
  const unknown = await client.callTool({ name: 'get_today_plan', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_today_plan with no plan yet: nulls and a note, and the library accepts it', unknown.isError !== true && unknown.structuredContent?.kind === null && unknown.structuredContent.workout === null && unknown.structuredContent.plan_status === 'unknown' && !!unknown.structuredContent.note, JSON.stringify(unknown).slice(0, 300))
  const none = await client.callTool({ name: 'get_upcoming_schedule', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_upcoming_schedule with no plan yet: an empty list', none.isError !== true && none.structuredContent?.count === 0 && Array.isArray(none.structuredContent.days), JSON.stringify(none).slice(0, 300))
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)     // Riyadh's day turns at 03:00 = midnight UTC
  const workout = (name) => ({ name, name_ar: 'سحب', muscles: ['Back', 'Biceps'], exercises: [
    { name: 'Lat Pulldown', name_ar: 'سحب عالي', sets: 4, reps_min: 12, reps_max: 15 }, { name: 'Plank', sets: 2, reps_min: 30, reps_max: 45, reps_unit: 'seconds' }] })
  const sentPlan = await post('link/sync', { ...phone, plan: { v: 1, today: day(0), has_plan: true, days: [
    { date: day(0), kind: 'workout', done: false, workout: workout('Pull A') }, { date: day(1), kind: 'rest' },
    { date: day(2), kind: 'workout', workout: workout('Legs') }, { date: day(3), kind: 'workout', workout: null }] } })
  ok('the phone sends a plan', sentPlan.status === 200 && sentPlan.plan === true, JSON.stringify(sentPlan))
  const todayPlan = await client.callTool({ name: 'get_today_plan', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_today_plan: today\'s workout with its exercises, and it passes the tool\'s own output schema',
    todayPlan.isError !== true && todayPlan.structuredContent?.kind === 'workout' && todayPlan.structuredContent.done === false && todayPlan.structuredContent.workout.exercises.length === 2
    && todayPlan.structuredContent.plan_status === 'current', JSON.stringify(todayPlan).slice(0, 300))
  const ahead = await client.callTool({ name: 'get_upcoming_schedule', arguments: { days: 3 } }).catch(e => ({ thrown: String(e) }))
  ok('get_upcoming_schedule: the three days after, a rest and two workouts (one with nothing planned)',
    ahead.isError !== true && ahead.structuredContent?.days.map(d => d.kind).join() === 'rest,workout,workout' && ahead.structuredContent.days[2].workout === null, JSON.stringify(ahead).slice(0, 300))
  const both = await client.callTool({ name: 'get_latest_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_latest_workout: the session and, beside it, today\'s plan and the days ahead — against its own output schema, and as text too',
    both.isError !== true && both.structuredContent?.workouts?.[0]?.date === '2026-12-21' && JSON.stringify(both.structuredContent.today_plan) === JSON.stringify(todayPlan.structuredContent)
    && both.structuredContent.upcoming_schedule.days.map(d => d.kind).join() === 'rest,workout,workout' && JSON.stringify(JSON.parse(both.content?.[0]?.text || '{}')) === JSON.stringify(both.structuredContent),
    JSON.stringify(both).slice(0, 300))
  // «ابدأ التمرين»: nothing reported, a start, an end — each against the tool's own output schema.
  const idle = await client.callTool({ name: 'get_active_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_active_workout with nothing reported: «none», nulls and a note — and the library accepts it', idle.isError !== true && idle.structuredContent?.status === 'none' && idle.structuredContent.in_progress === null && idle.structuredContent.workout === null && !!idle.structuredContent.note, JSON.stringify(idle).slice(0, 300))
  const startedAt = new Date(Date.now() - 4 * 60000).toISOString()
  const started = await post('link/sync', { ...phone, active: { v: 1, id: 'sess-1', started_at: startedAt, status: 'active', workout: workout('Pull A') } })
  ok('the phone says a session started', started.status === 200 && started.active === true, JSON.stringify(started))
  const running = await client.callTool({ name: 'get_active_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_active_workout: running, with its start in Riyadh\'s time and its exercises — against its own output schema',
    running.isError !== true && running.structuredContent?.status === 'active' && running.structuredContent.in_progress === true && running.structuredContent.session_id === 'sess-1'
    && /\+03:00$/.test(running.structuredContent.started_at) && running.structuredContent.minutes_since_start === 4 && running.structuredContent.workout.exercises.length === 2, JSON.stringify(running).slice(0, 300))
  const withIt = await client.callTool({ name: 'get_latest_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_latest_workout: active_workout beside the session and the plan — the same answer, and its schema holds',
    withIt.isError !== true && withIt.structuredContent?.active_workout?.status === 'active' && JSON.stringify(withIt.structuredContent.active_workout.workout) === JSON.stringify(running.structuredContent.workout)
    && withIt.structuredContent.workouts?.[0]?.date === '2026-12-21' && withIt.structuredContent.today_plan?.kind === 'workout', JSON.stringify(withIt).slice(0, 300))
  await post('link/sync', { ...phone, active: { v: 1, id: 'sess-1', started_at: startedAt, status: 'finished', ended_at: new Date().toISOString() } })
  const ended = await client.callTool({ name: 'get_active_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_active_workout: finished — not running, with when it ended and no workout', ended.isError !== true && ended.structuredContent?.status === 'finished' && ended.structuredContent.in_progress === false && ended.structuredContent.workout === null && /\+03:00$/.test(ended.structuredContent.ended_at), JSON.stringify(ended).slice(0, 300))
  ok('last_finished: null before, the saved session after — and still it after a session he drops', idle.structuredContent?.last_finished === null && running.structuredContent?.last_finished === null && ended.structuredContent?.last_finished?.session_id === 'sess-1', JSON.stringify(ended.structuredContent?.last_finished))
  await post('link/sync', { ...phone, active: { v: 1, id: 'sess-2', started_at: new Date().toISOString(), status: 'cancelled', ended_at: new Date().toISOString() } })
  const droppedAfter = await client.callTool({ name: 'get_latest_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('a dropped session after it: cancelled, and last_finished unchanged — against the schema', droppedAfter.isError !== true && droppedAfter.structuredContent?.active_workout?.status === 'cancelled' && droppedAfter.structuredContent.active_workout.last_finished?.session_id === 'sess-1', JSON.stringify(droppedAfter.structuredContent?.active_workout).slice(0, 300))
  // «المساعد يطلب»: filing, reading back, the phone's answer, taking one back — each against the tools' own schemas.
  const none0 = await client.callTool({ name: 'list_change_requests', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('list_change_requests with none filed: empty, and it may ask', none0.isError !== true && none0.structuredContent?.count === 0 && none0.structuredContent.can_propose === true, JSON.stringify(none0).slice(0, 200))
  const filed = await client.callTool({ name: 'propose_plan_edit', arguments: { note: 'نزيد مجموعة', changes: [{ op: 'set_sets', day: 'Pull A', exercise: 'Lat Pulldown', sets: 5 }, { op: 'swap', day: 'Pull A', exercise: 'Plank', to: 'Hanging Leg Raise' }] } }).catch(e => ({ thrown: String(e) }))
  ok('propose_plan_edit: filed as pending, told it waits for his approval — and its schema holds', filed.isError !== true && filed.structuredContent?.request?.status === 'pending' && filed.structuredContent.request.asked.changes.length === 2 && /waiting for the user's approval/.test(filed.structuredContent.message), JSON.stringify(filed).slice(0, 300))
  const plan = await client.callTool({ name: 'propose_new_plan', arguments: { plan: { name: 'Upper Lower', days: [{ name: 'Upper', exercises: [{ name: 'Bench Press', sets: 4, reps_min: 6, reps_max: 8 }] }, { name: 'Lower', exercises: [{ name: 'Leg Press' }] }] } } }).catch(e => ({ thrown: String(e) }))
  const weights = await client.callTool({ name: 'propose_today_weights', arguments: { exercises: [{ name: 'Lat Pulldown', weight: 62.5, reps: 10 }] } }).catch(e => ({ thrown: String(e) }))
  const sett = await client.callTool({ name: 'propose_settings', arguments: { rep_target: { min: 8, max: 12 }, deload: { action: 'start', days: 7, percent: 40 }, skip_today: true } }).catch(e => ({ thrown: String(e) }))
  ok('propose_new_plan, propose_today_weights, propose_settings: each filed, each answer passes its schema', [plan, weights, sett].every(x => x.isError !== true && x.structuredContent?.request?.status === 'pending')
    && weights.structuredContent.request.asked.date === day(0) && sett.structuredContent.request.asked.skip_day === true, JSON.stringify([plan, weights, sett]).slice(0, 400))
  const badAsk = await client.callTool({ name: 'propose_plan_edit', arguments: { changes: [{ op: 'set_sets', day: 'Pull A', exercise: 'Lat Pulldown', sets: 60 }] } }).catch(e => ({ thrown: String(e) }))
  ok('a request out of bounds is an error the model can read (or the library refuses it by the input schema)', badAsk.isError === true || !!badAsk.thrown, JSON.stringify(badAsk).slice(0, 200))
  const pulled = await post('link/requests', phone)
  ok('the phone fetches the four that wait', pulled.status === 200 && pulled.enabled === true && pulled.pending.length === 4, JSON.stringify(pulled).slice(0, 200))
  await post('link/requests/settle', { ...phone, id: filed.structuredContent.request.id, status: 'applied' })
  await post('link/requests/settle', { ...phone, id: plan.structuredContent.request.id, status: 'rejected' })
  await post('link/requests/settle', { ...phone, id: weights.structuredContent.request.id, status: 'failed', result: { reason: 'None of those exercises is in today\'s session.' } })
  const taken = await client.callTool({ name: 'withdraw_change_request', arguments: { id: sett.structuredContent.request.id } }).catch(e => ({ thrown: String(e) }))
  ok('withdraw_change_request: the one still waiting is taken back', taken.isError !== true && taken.structuredContent?.withdrawn === true)
  const listed = await client.callTool({ name: 'list_change_requests', arguments: { limit: 10 } }).catch(e => ({ thrown: String(e) }))
  ok('list_change_requests: applied, rejected, failed with its reason, withdrawn — against its schema',
    listed.isError !== true && listed.structuredContent?.requests.map(r => r.status).sort().join() === 'applied,failed,rejected,withdrawn'
    && listed.structuredContent.requests.find(r => r.status === 'failed').reason === 'None of those exercises is in today\'s session.' && listed.structuredContent.pending === 0, JSON.stringify(listed).slice(0, 400))
  const viaLatest = await client.callTool({ name: 'get_latest_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('get_latest_workout: change_requests beside the rest, and its schema holds', viaLatest.isError !== true && viaLatest.structuredContent?.change_requests?.count === 4 && viaLatest.structuredContent.change_requests.can_propose === true, JSON.stringify(viaLatest.structuredContent?.change_requests).slice(0, 300))
  const tooMany = await client.callTool({ name: 'get_upcoming_schedule', arguments: { days: 60 } }).catch(e => ({ thrown: String(e) }))
  ok('a number of days out of range is an error the model can read', tooMany.isError === true || !!tooMany.thrown, JSON.stringify(tooMany).slice(0, 160))
  const since = await client.callTool({ name: 'list_workouts_since', arguments: { since: '2026-12-01', limit: 10 } })
  ok('list_workouts_since: the same session', since.structuredContent?.count === 1 && since.isError !== true)
  const bad = await client.callTool({ name: 'list_workouts_since', arguments: { since: 'last week' } }).catch(e => ({ thrown: String(e) }))
  ok('a bad date is an error the model can read, not a crash', bad.isError === true || !!bad.thrown, JSON.stringify(bad).slice(0, 160))

  // Access tokens expire: the library refreshes by itself.
  await dev.store.db.query(`update meran_link.tokens set expires_at = now() - interval '1 second' where kind = 'access'`)
  const before = mem.tokens.access_token
  const again = await client.callTool({ name: 'get_latest_workout', arguments: {} }).catch(e => ({ thrown: String(e) }))
  ok('after the access token expires, the library refreshes and reads again', again.structuredContent?.count === 1 && mem.tokens.access_token !== before, JSON.stringify(again).slice(0, 200))

  // He ends the link: the library is turned away and cannot refresh its way back.
  await post('link/revoke', phone)
  authUrl = null
  const after = await client.callTool({ name: 'get_latest_workout', arguments: {} }).catch(e => ({ thrown: e }))
  ok('after «إلغاء الربط»: no read, and the library is sent to sign in again', !!after.thrown && !after.structuredContent, String(after.thrown).slice(0, 160))
  await client.close().catch(() => {})
} catch (e) { ok('connected and read', false, String(e?.stack || e)) }

await dev.close()
const failed = out.filter(r => !r[1]).length
console.log(`\n${out.length - failed}/${out.length} passed`)
process.exit(failed ? 1 : 0)

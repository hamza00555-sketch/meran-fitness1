// Specs for «ربط المساعد»: Hamza links an assistant to his workout log,
// read-only, and can end the link from the app.
//
//   node --test tests/assistant-link.test.mjs
//
// His rules, each one a test here:
//   · only the date, the exercise names, the weights and their unit, the
//     sets and the reps are shared — nothing else leaves the phone, and
//     nothing else is stored or answered
//   · access is bound to his own link, never a public address, and no
//     key or token rides in a URL
//   · the assistant can read and nothing more: no tool writes, and its
//     token opens no other route
//   · ending the link from the app stops the reading at once
//   · the way sessions are saved does not change: the link only watches
//
// The store here is the real schema.sql in an in-process Postgres
// (scripts/assistant-link-pglite.mjs), so the functions that decide
// access are the ones under test. Nothing leaves the machine.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'

globalThis.localStorage = {
  _d: new Map(),
  getItem(k) { return this._d.has(k) ? this._d.get(k) : null },
  setItem(k, v) { this._d.set(k, String(v)) },
  removeItem(k) { this._d.delete(k) },
  clear() { this._d.clear() },
  key(i) { return [...this._d.keys()][i] ?? null },
  get length() { return this._d.size },
}

const { cleanWorkout, SHARED_KEYS } = await import('../server/assistant-link/shape.js')
const { createLinkServer, unconfigured, redirectAllowed, CHATGPT_REDIRECTS, routeOf } = await import('../server/assistant-link/core.js')
const { TOOLS, MODERN, SCOPE } = await import('../server/assistant-link/mcp.js')
const { localStore } = await import('../scripts/assistant-link-pglite.mjs')
const { projectSession, planSync } = await import('../src/assistantLink/project.js')
const { PER_USER_KEYS, GLOBAL_KEYS, switchUser } = await import('../src/utils.js')

const ORIGIN = 'https://meran.example'
const CALLBACK = 'https://chatgpt.com/connector_platform_oauth_redirect'

// A session as the app saves it — with everything the app keeps that an
// assistant must never see.
const session = (over = {}) => ({
  id: 1766300000000,
  date: '2026-12-21T17:30:00',
  title: 'يوم الأرجل', dayName: 'Legs', duration: 3720, notes: 'الركبة اليمين تعبانة', bodyWeight: 82.5,
  deload: { pct: 40 }, xp: 250, mood: 4, planIndex: 2,
  exercises: [
    { name: 'Leg Press', muscle: 'legs', notes: 'القدم فوق', rest: 120, was: { sets: 3 },
      sets: [{ weight: 95, reps: 12, done: true, rpe: 8, pr: true }, { weight: 100, reps: 10, done: true }, { weight: 100, reps: 10, done: false }] },
    { name: 'Plank', unit: 'sec', sets: [{ weight: '', reps: 45, done: true }] },
    { name: 'Skipped Curl', sets: [{ weight: 20, reps: 10, done: false }] },
  ],
  ...over,
})

const keysOf = (w) => {
  const seen = { workout: new Set(Object.keys(w)), exercise: new Set(), set: new Set() }
  for (const ex of w.exercises) {
    Object.keys(ex).forEach(k => seen.exercise.add(k))
    for (const s of ex.sets) Object.keys(s).forEach(k => seen.set.add(k))
  }
  return seen
}
const onlyShared = (w) => {
  const seen = keysOf(w)
  for (const part of ['workout', 'exercise', 'set']) {
    for (const k of seen[part]) assert.ok(SHARED_KEYS[part].includes(k), `${part} carries «${k}», which is not on his list`)
  }
}

// ── the shape: his list, and nothing else ─────────────────────

test('a saved session is shared as date, exercise names, weights with their unit, sets and reps — nothing else', () => {
  const p = projectSession(session(), {})
  assert.equal(p.id, '1766300000000')
  assert.equal(p.day, '2026-12-21')
  onlyShared(p.data)
  assert.deepEqual(p.data.exercises.map(e => e.name), ['Leg Press', 'Plank'], 'an exercise he skipped is not in it')
  assert.deepEqual(p.data.exercises[0].sets, [
    { weight: 95, unit: 'kg', reps: 12 },
    { weight: 100, unit: 'kg', reps: 10 },
  ], 'the set he did not do is not in it')
  assert.deepEqual(p.data.exercises[1].sets, [{ weight: null, reps: 45, reps_unit: 'seconds' }], 'a timed bodyweight set says so')
  const text = JSON.stringify(p)
  for (const secret of ['الركبة', '82.5', 'يوم الأرجل', '3720', 'القدم فوق', 'rpe', 'deload', 'xp', 'mood']) {
    assert.ok(!text.includes(secret), `«${secret}» left the phone`)
  }
})

test('the shape refuses what is not a workout, and drops any field it does not know', () => {
  assert.equal(cleanWorkout(null), null)
  assert.equal(cleanWorkout({ date: '21/12/2026', exercises: [] }), null)
  assert.equal(cleanWorkout({ date: '2026-12-21', exercises: [{ name: 'X', sets: [] }] }), null, 'no sets, no workout')
  const w = cleanWorkout({
    date: '2026-12-21', user: 'hamza', email: 'x@y.z', notes: 'n',
    exercises: [{ name: 'Bench', name_ar: 'بنش', secret: 1, sets: [{ weight: '60', reps: '8', note: 'heavy', done: true }, { weight: -5, reps: 0 }] }],
  })
  onlyShared(w)
  assert.deepEqual(w, { date: '2026-12-21', exercises: [{ name: 'Bench', name_ar: 'بنش', sets: [{ weight: 60, unit: 'kg', reps: 8 }] }] })
})

test('a session logged without ticks is shared as it happened; an empty one is not shared at all', () => {
  const p = projectSession(session({ exercises: [{ name: 'Squat', sets: [{ weight: 80, reps: 5 }, { weight: '', reps: '' }] }] }), {})
  assert.deepEqual(p.data.exercises, [{ name: 'Squat', sets: [{ weight: 80, unit: 'kg', reps: 5 }] }])
  assert.equal(projectSession(session({ exercises: [] }), {}), null)
  assert.equal(projectSession({ date: '2026-12-21' }, {}), null, 'no id, nothing to name it by')
})

test('the sync sends only what changed, drops what he deleted, and holds back sessions before the day he chose', () => {
  const a = session({ id: 1, date: '2026-12-01T10:00:00' })
  const b = session({ id: 2, date: '2026-12-21T10:00:00' })
  const first = planSync({ sessions: [b, a], since: null, synced: {} })
  assert.deepEqual(first.upsert.map(x => x.id), ['2', '1'])
  assert.deepEqual(first.remove, [])

  const again = planSync({ sessions: [b, a], since: null, synced: first.marks })
  assert.deepEqual(again.upsert, [], 'nothing changed, nothing sent')

  const edited = { ...b, exercises: [{ name: 'Leg Press', sets: [{ weight: 110, reps: 8, done: true }] }] }
  const third = planSync({ sessions: [edited, a], since: null, synced: first.marks })
  assert.deepEqual(third.upsert.map(x => x.id), ['2'], 'only the edited session goes')

  const deleted = planSync({ sessions: [b], since: null, synced: first.marks })
  assert.deepEqual(deleted.remove, ['1'], 'a session he deleted is removed from the copy')

  const fromToday = planSync({ sessions: [b, a], since: '2026-12-21', synced: {} })
  assert.deepEqual(fromToday.upsert.map(x => x.id), ['2'], '«الحصص الجديدة بس»: the old one stays on the phone')

  // A note he adds to a session changes nothing an assistant sees: nothing is sent.
  const noted = planSync({ sessions: [{ ...b, notes: 'another note', duration: 1 }, a], since: null, synced: first.marks })
  assert.deepEqual(noted.upsert, [])
})

test('the link\'s keys are his own: one per user, wiped with his data; the pending revokes belong to the device', () => {
  assert.ok(PER_USER_KEYS.includes('meran_assistant_link'))
  assert.ok(GLOBAL_KEYS.has('meran_assistant_revokes'))
  assert.ok(GLOBAL_KEYS.has('meran_assistant_owner') && !PER_USER_KEYS.includes('meran_assistant_owner'), 'the device\'s claim outlives a data wipe')
  assert.ok(!PER_USER_KEYS.includes('meran_assistant_revokes'), 'a data wipe must not forget a link still to be ended')
})

// ── the server ────────────────────────────────────────────────

const b64u = (buf) => Buffer.from(buf).toString('base64url')
const pkce = () => {
  const verifier = b64u(randomBytes(32))
  return { verifier, challenge: b64u(createHash('sha256').update(verifier).digest()) }
}

async function rig({ extraRedirects = [] } = {}) {
  const store = await localStore()
  const server = createLinkServer({ origin: ORIGIN, rpc: store.rpc, extraRedirects })
  const call = (method, route, { body, query, headers = {} } = {}) =>
    server.handle({ method, route, query, headers, body }).then(r => ({
      status: r.status, headers: r.headers, text: r.body,
      json: (() => { try { return JSON.parse(r.body) } catch { return null } })(),
    }))
  // Every phone of a rig is the same device (its owner key) unless told otherwise.
  const device = b64u(randomBytes(32))
  const phone = (id = 'ml_' + b64u(randomBytes(18)), key = b64u(randomBytes(32)), owner = device) => ({
    id, key,
    post: (route, extra = {}) => call('POST', `link/${route}`, { body: { link_id: id, device_key: key, ...(route === 'start' ? { owner_key: owner } : null), ...extra } }),
  })
  // The assistant's side of OAuth, as ChatGPT would run it.
  async function connect(pairCode, { name = 'ChatGPT' } = {}) {
    const reg = await call('POST', 'register', { body: { client_name: name, redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none' } })
    assert.equal(reg.status, 201)
    const { verifier, challenge } = pkce()
    const params = {
      response_type: 'code', client_id: reg.json.client_id, redirect_uri: CALLBACK, state: 'st-1',
      code_challenge: challenge, code_challenge_method: 'S256', scope: SCOPE, resource: `${ORIGIN}/mcp`,
    }
    const page = await call('GET', 'authorize', { query: params })
    assert.equal(page.status, 200)
    const ans = await call('POST', 'authorize', { body: { ...params, decision: 'allow', pair_code: pairCode } })
    if (!ans.json?.redirect) return { failed: ans, params, verifier, client_id: reg.json.client_id }
    const back = new URL(ans.json.redirect)
    const tok = await call('POST', 'token', { body: {
      grant_type: 'authorization_code', code: back.searchParams.get('code'), client_id: reg.json.client_id,
      redirect_uri: CALLBACK, code_verifier: verifier,
    } })
    return { back, tok, params, verifier, client_id: reg.json.client_id, access: tok.json?.access_token, refresh: tok.json?.refresh_token }
  }
  const mcp = (access, message, headers = {}) =>
    call('POST', 'mcp', { body: message, headers: { ...(access ? { authorization: `Bearer ${access}` } : null), ...headers } })
  const tool = async (access, name, args = {}) => {
    const r = await mcp(access, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } })
    return { status: r.status, out: r.json?.result?.structuredContent, raw: r.json }
  }
  return { store, server, call, phone, connect, mcp, tool }
}

const item = (id, day, sets = [{ weight: 60, reps: 8 }], name = 'Bench Press') => ({
  id: String(id), seq: id, day, data: { date: day, exercises: [{ name, sets }] },
})

test('a deployment with no store says so on every route and does nothing', async () => {
  const off = unconfigured()
  for (const route of ['mcp', 'asm', 'link/start', 'token']) {
    const r = await off.handle({ method: 'POST', route, headers: {}, body: {} })
    assert.equal(r.status, 503)
    assert.equal(JSON.parse(r.body).error, 'not_configured')
  }
})

test('where the link is live: the production deployment only — previews and local builds stay off, and variables still win', async () => {
  const { DEPLOYMENT, serverConfig, appHasLink } = await import('../server/assistant-link/deployment.js')
  const vars = { MERAN_LINK_ORIGIN: 'https://x.test', MERAN_LINK_SUPABASE_URL: 'https://db.test', MERAN_LINK_SUPABASE_KEY: 'k' }

  // Hamza switched it on (21 Dec 2026). Flipping `enabled` takes it away everywhere.
  assert.equal(DEPLOYMENT.enabled, true)
  assert.deepEqual(serverConfig({ VERCEL_ENV: 'production' }),
    { origin: DEPLOYMENT.origin, storeUrl: DEPLOYMENT.storeUrl, storeKey: DEPLOYMENT.storeKey })
  assert.equal(appHasLink({ VERCEL_ENV: 'production' }), true)

  // A preview or a laptop is not the live app: no server, no link in the build.
  for (const env of [{}, { VERCEL_ENV: 'preview' }, { VERCEL_ENV: 'development' }]) {
    assert.equal(serverConfig(env), null)
    assert.equal(appHasLink(env), false)
  }

  // Told explicitly, either way.
  assert.deepEqual(serverConfig({ ...vars, VERCEL_ENV: 'preview' }), { origin: 'https://x.test', storeUrl: 'https://db.test', storeKey: 'k' })
  assert.equal(serverConfig({ MERAN_LINK_ORIGIN: 'https://x.test' }), null, 'half a configuration is none')
  assert.equal(appHasLink({ VITE_ASSISTANT_LINK: '1' }), true)
  assert.equal(appHasLink({ VITE_ASSISTANT_LINK: '0', VERCEL_ENV: 'production' }), false)

  // What is committed is an address and a publishable key — never a secret key.
  assert.match(DEPLOYMENT.origin, /^https:\/\/[a-z0-9.-]+$/)
  assert.match(DEPLOYMENT.storeUrl, /^https:\/\/[a-z0-9]+\.supabase\.co$/)
  assert.match(DEPLOYMENT.storeKey, /^sb_publishable_/)
  assert.doesNotMatch(JSON.stringify(DEPLOYMENT), /sb_secret_|service_role|eyJ/)
})

test('the whole link: phone starts it, the assistant signs in with the code typed on Meran\'s page, and reads — read-only', async () => {
  const t = await rig()
  const ph = t.phone()

  // The phone starts a link and saves a workout.
  assert.equal((await ph.post('start', { since: null })).status, 200)
  const sent = await ph.post('sync', { upsert: [
    { ...item(1, '2026-12-19'), data: { ...item(1, '2026-12-19').data, notes: 'private', owner: 'hamza' } },
    item(2, '2026-12-21', [{ weight: 95, reps: 12 }, { weight: 100, reps: 10 }], 'Leg Press'),
  ] })
  assert.deepEqual(sent.json, { ok: true, count: 2 })

  // No token: the server says how to sign in, and gives nothing.
  const anon = await t.mcp(null, { jsonrpc: '2.0', id: 1, method: 'tools/list' })
  assert.equal(anon.status, 401)
  assert.match(anon.headers['WWW-Authenticate'], /^Bearer resource_metadata="https:\/\/meran\.example\/\.well-known\/oauth-protected-resource\/mcp", scope="workouts\.read"/)
  const junk = await t.mcp('not-a-token', { jsonrpc: '2.0', id: 1, method: 'tools/list' })
  assert.equal(junk.status, 401)

  // Discovery, as ChatGPT reads it.
  const prm = (await t.call('GET', 'prm/mcp')).json
  assert.deepEqual(prm.authorization_servers, [ORIGIN])
  assert.equal(prm.resource, `${ORIGIN}/mcp`, 'the resource is the address he gives the assistant, exactly')
  assert.equal((await t.call('GET', 'prm')).json.resource, `${ORIGIN}/mcp`)
  const asm = (await t.call('GET', 'asm')).json
  assert.equal(asm.issuer, ORIGIN)
  assert.deepEqual(asm.code_challenge_methods_supported, ['S256'])
  assert.deepEqual(asm.token_endpoint_auth_methods_supported, ['none'])
  assert.equal(asm.authorization_response_iss_parameter_supported, true)

  // Pairing: the code from the app, typed on the consent page.
  const pair = await ph.post('pair')
  assert.match(pair.json.code, /^\d{9}$/)
  const c = await t.connect(pair.json.code)
  assert.equal(c.back.origin + c.back.pathname, CALLBACK)
  assert.equal(c.back.searchParams.get('state'), 'st-1')
  assert.equal(c.back.searchParams.get('iss'), ORIGIN, 'every authorization response names its issuer')
  assert.equal(c.tok.status, 200)
  assert.equal(c.tok.json.token_type, 'Bearer')
  assert.equal(c.tok.json.scope, SCOPE)

  // The tools: two, both read-only.
  const list = await t.mcp(c.access, { jsonrpc: '2.0', id: 2, method: 'tools/list' })
  assert.deepEqual(list.json.result.tools.map(x => x.name), ['get_latest_workout', 'list_workouts_since'])
  for (const x of list.json.result.tools) assert.equal(x.annotations.readOnlyHint, true)

  const latest = await t.tool(c.access, 'get_latest_workout')
  assert.equal(latest.out.count, 1)
  assert.deepEqual(latest.out.workouts[0], {
    date: '2026-12-21',
    exercises: [{ name: 'Leg Press', sets: [{ weight: 95, unit: 'kg', reps: 12 }, { weight: 100, unit: 'kg', reps: 10 }] }],
  })

  const since = await t.tool(c.access, 'list_workouts_since', { since: '2026-12-01' })
  assert.deepEqual(since.out.workouts.map(w => w.date), ['2026-12-19', '2026-12-21'], 'oldest first')
  since.out.workouts.forEach(onlyShared)
  assert.ok(!JSON.stringify(since.raw).includes('private'), 'a field the phone should not have sent was not stored')
  const later = await t.tool(c.access, 'list_workouts_since', { since: '2026-12-20' })
  assert.deepEqual(later.out.workouts.map(w => w.date), ['2026-12-21'])
  const bad = await t.tool(c.access, 'list_workouts_since', { since: 'yesterday' })
  assert.equal(bad.raw.result.isError, true)

  // A new workout saved on the phone is there on the next read — nothing sent by hand.
  await ph.post('sync', { upsert: [item(3, '2026-12-22', [{ weight: 40, reps: 15 }], 'Lat Pulldown')] })
  const next = await t.tool(c.access, 'get_latest_workout')
  assert.equal(next.out.workouts[0].date, '2026-12-22')
  assert.equal(next.out.workouts[0].exercises[0].name, 'Lat Pulldown')

  // The phone sees who is linked and when it was read.
  const st = (await ph.post('status')).json
  assert.equal(st.sessions, 3)
  assert.deepEqual(st.assistants.map(a => a.name), ['ChatGPT'])
  assert.ok(st.last_read_at)

  // He ends the link from the app: the reading stops at once, the copy is gone.
  assert.equal((await ph.post('revoke')).status, 200)
  const after = await t.tool(c.access, 'get_latest_workout')
  assert.equal(after.status, 401, 'the access token died with the link')
  const refresh = await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client_id } })
  assert.equal(refresh.json.error, 'invalid_grant', 'and it cannot be renewed')
  assert.equal((await ph.post('status')).status, 404)
  const left = await t.store.db.query('select (select count(*) from meran_link.sessions) + (select count(*) from meran_link.tokens) + (select count(*) from meran_link.grants) + (select count(*) from meran_link.links) as n')
  assert.equal(Number(left.rows[0].n), 0, 'nothing of the link is left on the server')
  await t.store.close()
})

test('the assistant\'s token reads and does nothing else', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-21')] })
  const c = await t.connect((await ph.post('pair')).json.code)

  // No tool writes.
  assert.equal(TOOLS.length, 2)
  for (const name of ['delete_workout', 'update_workout', 'add_workout', 'log_set']) {
    const r = await t.tool(c.access, name, { id: '1' })
    assert.equal(r.raw.error.code, -32602, `${name} is not a tool`)
  }
  // The token is not the phone's key: it opens none of the phone's routes.
  for (const route of ['sync', 'revoke', 'status', 'pair']) {
    const r = await t.call('POST', `link/${route}`, { body: { link_id: ph.id, device_key: c.access, upsert: [item(9, '2026-12-25')], remove: ['1'] } })
    assert.equal(r.status, 403, `link/${route} with the assistant's token`)
  }
  // The refresh token is not an access token.
  assert.equal((await t.tool(c.refresh, 'get_latest_workout')).status, 401)
  // Everything is still there.
  assert.equal((await ph.post('status')).json.sessions, 1)
  // /mcp takes POST only, and a browser on another site is turned away.
  assert.equal((await t.call('GET', 'mcp', { headers: { authorization: `Bearer ${c.access}` } })).status, 405)
  assert.equal((await t.call('DELETE', 'mcp', { headers: { authorization: `Bearer ${c.access}` } })).status, 405)
  assert.equal((await t.mcp(c.access, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { origin: 'https://evil.example' })).status, 403)
  assert.equal((await t.mcp(c.access, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { origin: 'https://chatgpt.com' })).status, 200)
  await t.store.close()
})

test('one link cannot read another, and only the phone that made a link can change or end it', async () => {
  const t = await rig()
  const mine = t.phone(), other = t.phone()
  await mine.post('start', { since: null })
  await other.post('start', { since: null })
  await mine.post('sync', { upsert: [item(1, '2026-12-21', [{ weight: 100, reps: 5 }], 'Mine')] })
  await other.post('sync', { upsert: [item(1, '2026-12-22', [{ weight: 20, reps: 5 }], 'Theirs')] })

  const c = await t.connect((await other.post('pair')).json.code)
  const got = await t.tool(c.access, 'list_workouts_since', { since: '2000-01-01' })
  assert.deepEqual(got.out.workouts.map(w => w.exercises[0].name), ['Theirs'], 'a token reads its own link and no other')

  // Someone who knows the link's id but not its key gets nowhere.
  const thief = t.phone(mine.id, b64u(randomBytes(32)))
  for (const route of ['sync', 'status', 'pair', 'revoke']) assert.equal((await thief.post(route, { upsert: [] })).status, 403, route)
  assert.equal((await thief.post('start', { since: null })).status, 409, 'nor take the id over')
  assert.equal((await thief.post('status')).status, 403, 'the id still answers to its own key only')
  assert.equal((await mine.post('status')).json.sessions, 1)
  await t.store.close()
})

test('the server answers to one phone: the first to link owns it, and a stranger who opens the app cannot park a log there', async () => {
  const t = await rig()
  const mine = t.phone()
  assert.equal((await mine.post('start', { since: null })).status, 200, 'the first phone claims the server')

  const stranger = t.phone(undefined, undefined, b64u(randomBytes(32)))
  const no = await stranger.post('start', { since: null })
  assert.equal(no.status, 403)
  assert.equal(no.json.error, 'not_owner')
  assert.equal((await stranger.post('sync', { upsert: [item(1, '2026-12-21')] })).status, 403, 'and has no link to send anything to')
  assert.equal(Number((await t.store.db.query('select count(*) as n from meran_link.links')).rows[0].n), 1)
  assert.equal((await t.call('POST', 'link/start', { body: { link_id: 'ml_' + b64u(randomBytes(18)), device_key: b64u(randomBytes(32)) } })).status, 400, 'nor without a claim at all')

  // The owner ends his link and starts another — another profile on his phone, say: still his.
  await mine.post('revoke')
  assert.equal((await t.phone().post('start', { since: null })).status, 200)
  assert.equal((await stranger.post('start', { since: null })).status, 403, 'an empty server is still his')

  // Only the hash of the claim is kept.
  const row = (await t.store.db.query('select key_hash from meran_link.owner')).rows
  assert.equal(row.length, 1)
  assert.match(row[0].key_hash, /^[0-9a-f]{64}$/)
  await t.store.close()
})

test('the pairing code: nine digits, one use, ten minutes, and guessing is shut out', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })

  // Wrong code: refused, and nothing is granted.
  const wrong = await t.connect('000000000')
  assert.equal(wrong.failed.status, 400)
  assert.equal(wrong.failed.json.error, 'bad_code')

  // One use.
  const code = (await ph.post('pair')).json.code
  assert.ok((await t.connect(code)).access)
  assert.equal((await t.connect(code)).failed.json.error, 'bad_code', 'the same code does not link a second assistant')

  // A new code replaces the old one.
  const first = (await ph.post('pair')).json.code
  const second = (await ph.post('pair')).json.code
  if (first !== second) assert.equal((await t.connect(first)).failed.json.error, 'bad_code')

  // Ten minutes.
  await t.store.db.query(`update meran_link.pairings set expires_at = now() - interval '1 second'`)
  assert.equal((await t.connect(second)).failed.json.error, 'bad_code', 'an expired code is no code')

  // Guessing: after twenty misses nobody pairs until the window passes — a right code included.
  const good = (await ph.post('pair')).json.code
  let throttled = null
  for (let i = 0; i < 25 && !throttled; i++) {
    const r = await t.connect(String(100000000 + i))
    if (r.failed.json.error === 'throttled') throttled = i
  }
  assert.ok(throttled !== null && throttled <= 20, 'guessing is cut off')
  assert.equal((await t.connect(good)).failed.status, 429)
  await t.store.close()
})

test('OAuth: only ChatGPT\'s callbacks, PKCE is required and checked, a code works once, refresh rotates', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })

  // Registration: ChatGPT's callbacks only, public clients only.
  for (const uri of ['https://evil.example/cb', 'http://chatgpt.com/connector_platform_oauth_redirect', 'https://chatgpt.com.evil.example/connector/oauth/x', 'https://chatgpt.com/connector/oauth/', 'https://user:pw@chatgpt.com/connector/oauth/abc']) {
    const r = await t.call('POST', 'register', { body: { redirect_uris: [uri] } })
    assert.equal(r.status, 400, uri)
  }
  assert.equal((await t.call('POST', 'register', { body: { redirect_uris: ['https://chatgpt.com/connector/oauth/cb_123'] } })).status, 201)
  // A client that asks for a secret is registered as what every client here is: public, PKCE only.
  const asked = await t.call('POST', 'register', { body: { redirect_uris: [CALLBACK], token_endpoint_auth_method: 'client_secret_post' } })
  assert.equal(asked.status, 201)
  assert.equal(asked.json.token_endpoint_auth_method, 'none')
  assert.equal(asked.json.client_secret, undefined, 'no secret is ever issued')
  assert.ok(redirectAllowed(CALLBACK, CHATGPT_REDIRECTS))
  assert.ok(!redirectAllowed(`${CALLBACK}#x`, CHATGPT_REDIRECTS))

  // The consent page: an unknown client is shown an error and sent nowhere.
  const stranger = await t.call('GET', 'authorize', { query: { client_id: 'nobody', redirect_uri: 'https://evil.example/cb', response_type: 'code' } })
  assert.equal(stranger.status, 400)
  assert.ok(!stranger.headers.Location)

  const reg = (await t.call('POST', 'register', { body: { client_name: 'ChatGPT <b>', redirect_uris: [CALLBACK] } })).json
  const { verifier, challenge } = pkce()
  const params = { response_type: 'code', client_id: reg.client_id, redirect_uri: CALLBACK, state: 's', code_challenge: challenge, code_challenge_method: 'S256', scope: SCOPE, resource: `${ORIGIN}/mcp` }

  // A registered client with another redirect: not trusted either.
  assert.equal((await t.call('GET', 'authorize', { query: { ...params, redirect_uri: 'https://chatgpt.com/connector/oauth/other' } })).status, 400)
  // No PKCE, plain PKCE, a foreign resource, a wider scope: sent back with an error, never a code.
  for (const [bad, error] of [
    [{ code_challenge: '', code_challenge_method: '' }, 'invalid_request'],
    [{ code_challenge_method: 'plain' }, 'invalid_request'],
    [{ resource: 'https://other.example/mcp' }, 'invalid_target'],
    [{ scope: 'workouts.read workouts.write' }, 'invalid_scope'],
    [{ response_type: 'token' }, 'unsupported_response_type'],
  ]) {
    const r = await t.call('GET', 'authorize', { query: { ...params, ...bad } })
    assert.equal(r.status, 302)
    const back = new URL(r.headers.Location)
    assert.equal(back.searchParams.get('error'), error)
    assert.equal(back.searchParams.get('iss'), ORIGIN)
    assert.equal(back.searchParams.get('code'), null)
  }
  // The page itself: escaped, framed by nobody, scripts by nonce only.
  const page = await t.call('GET', 'authorize', { query: params })
  assert.equal(page.status, 200)
  assert.ok(page.text.includes('ChatGPT &lt;b&gt;') && !page.text.includes('ChatGPT <b>'), 'the client\'s name is escaped')
  assert.match(page.headers['Content-Security-Policy'], /frame-ancestors 'none'/)
  assert.equal(page.headers['X-Frame-Options'], 'DENY')

  // «ارفض»: back to the assistant with access_denied, and the code is still his to use.
  const code = (await ph.post('pair')).json.code
  const no = await t.call('POST', 'authorize', { body: { ...params, decision: 'deny', pair_code: code } })
  assert.equal(new URL(no.json.redirect).searchParams.get('error'), 'access_denied')

  // Allow → a code; the wrong verifier burns it; the right one cannot bring it back.
  const yes = await t.call('POST', 'authorize', { body: { ...params, decision: 'allow', pair_code: code } })
  const authCode = new URL(yes.json.redirect).searchParams.get('code')
  const exchange = (over = {}) => t.call('POST', 'token', { body: { grant_type: 'authorization_code', code: authCode, client_id: reg.client_id, redirect_uri: CALLBACK, code_verifier: verifier, ...over } })
  assert.equal((await exchange({ code_verifier: b64u(randomBytes(32)) })).json.error, 'invalid_grant')
  assert.equal((await exchange()).json.error, 'invalid_grant', 'an authorization code works once')

  // A clean run, then refresh: the old refresh token dies when it is used.
  const c = await t.connect((await ph.post('pair')).json.code)
  const r1 = await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client_id } })
  assert.equal(r1.status, 200)
  assert.notEqual(r1.json.refresh_token, c.refresh)
  assert.equal((await t.tool(r1.json.access_token, 'get_latest_workout')).status, 200)
  const r2 = await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client_id } })
  assert.equal(r2.json.error, 'invalid_grant', 'a refresh token works once')
  assert.equal((await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: r1.json.refresh_token, client_id: 'someone-else-entirely' } })).json.error, 'invalid_grant')
  assert.equal((await t.call('POST', 'token', { body: { grant_type: 'password', username: 'a', password: 'b' } })).json.error, 'unsupported_grant_type')

  // An access token lasts an hour.
  await t.store.db.query(`update meran_link.tokens set expires_at = now() - interval '1 second' where kind = 'access'`)
  assert.equal((await t.tool(r1.json.access_token, 'get_latest_workout')).status, 401)
  await t.store.close()
})

test('the server keeps no secret it could leak: keys, codes and tokens are stored as hashes only', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-21')] })
  const pair = (await ph.post('pair')).json.code
  const spare = (await t.phone().post('start', { since: null }))   // a second link, left unpaired
  assert.equal(spare.status, 200)
  const c = await t.connect(pair)
  const live = (await ph.post('pair')).json.code                  // a pairing code still waiting

  let dump = ''
  for (const table of ['owner', 'links', 'sessions', 'pairings', 'clients', 'auth_codes', 'tokens', 'grants', 'throttle']) {
    const r = await t.store.db.query(`select * from meran_link.${table}`)
    dump += JSON.stringify(r.rows)
  }
  for (const [what, secret] of [['the phone\'s key', ph.key], ['the access token', c.access], ['the refresh token', c.refresh], ['a waiting pairing code', live], ['the PKCE verifier', c.verifier]]) {
    assert.ok(!dump.includes(secret), `${what} is stored in the clear`)
  }
  await t.store.close()
})

test('sessions before the day he chose are not stored, and a session he deletes or edits follows to the copy', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: '2026-12-21' })
  const r = await ph.post('sync', { upsert: [item(1, '2026-12-20'), item(2, '2026-12-21'), item(3, '2026-12-22')] })
  assert.equal(r.json.count, 2, 'the day before stays on the phone even if it is sent')
  const c = await t.connect((await ph.post('pair')).json.code)
  const all = () => t.tool(c.access, 'list_workouts_since', { since: '2000-01-01' }).then(x => x.out.workouts)
  assert.deepEqual((await all()).map(w => w.date), ['2026-12-21', '2026-12-22'])

  await ph.post('sync', { upsert: [item(3, '2026-12-22', [{ weight: 70, reps: 6 }])], remove: ['2'] })
  const now = await all()
  assert.deepEqual(now.map(w => w.date), ['2026-12-22'])
  assert.equal(now[0].exercises[0].sets[0].weight, 70)

  // A sync is all or nothing, and never trusts a malformed item.
  const mixed = await ph.post('sync', { upsert: [{ id: '4', seq: 4, data: { date: 'nope', exercises: [] } }, { id: '', data: item(5, '2026-12-23').data }] })
  assert.equal(mixed.json.count, 1)
  // The limit on an answer.
  const many = Array.from({ length: 60 }, (_, i) => item(100 + i, '2026-12-25'))
  await ph.post('sync', { upsert: many })
  const page = await t.tool(c.access, 'list_workouts_since', { since: '2026-12-25', limit: 50 })
  assert.equal(page.out.count, 50)
  assert.equal(page.out.has_more, true)
  await t.store.close()
})

test('a link whose phone has been silent for ninety days ends by itself — a lost phone leaves no copy behind', async () => {
  const t = await rig()
  const ph = t.phone(), other = t.phone()
  await ph.post('start', { since: null })
  await other.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-21')] })
  const c = await t.connect((await ph.post('pair')).json.code)
  assert.equal((await t.tool(c.access, 'get_latest_workout')).status, 200)

  // 89 days: still his.
  await t.store.db.query(`update meran_link.links set seen_at = now() - interval '89 days', created_at = now() - interval '200 days'`)
  assert.equal((await t.tool(c.access, 'get_latest_workout')).status, 200)
  // The phone speaking (a sync, a status) renews it.
  await ph.post('status')
  const seen = await t.store.db.query(`select seen_at > now() - interval '1 minute' as fresh from meran_link.links where id = $1`, [ph.id])
  assert.equal(seen.rows[0].fresh, true)

  // 91 days of silence: the assistant is turned away, and the copy goes with the link.
  await t.store.db.query(`update meran_link.links set seen_at = now() - interval '91 days' where id = $1`, [ph.id])
  await t.store.db.query(`update meran_link.tokens set expires_at = now() + interval '1 hour'`)
  assert.equal((await t.tool(c.access, 'get_latest_workout')).status, 401)
  assert.equal((await t.call('POST', 'token', { body: { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client_id } })).json.error, 'invalid_grant')
  assert.equal(Number((await t.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n), 0)
  assert.equal((await ph.post('status')).status, 404, 'the phone learns its link is gone')
  // A link nobody reads is swept the same way, the next time any phone speaks.
  await t.store.db.query(`update meran_link.links set seen_at = now() - interval '91 days' where id = $1`, [other.id])
  const third = t.phone()
  await third.post('start', { since: null })
  assert.equal(Number((await t.store.db.query('select count(*) as n from meran_link.links')).rows[0].n), 1)
  await t.store.close()
})

test('the tools answer both eras of the protocol on one endpoint', async () => {
  const t = await rig()
  const ph = t.phone()
  await ph.post('start', { since: null })
  await ph.post('sync', { upsert: [item(1, '2026-12-21')] })
  const { access } = await t.connect((await ph.post('pair')).json.code)

  // The handshake era.
  const init = await t.mcp(access, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } } })
  assert.equal(init.json.result.protocolVersion, '2025-06-18')
  assert.equal(init.json.result.serverInfo.name, 'meran-workouts')
  assert.equal((await t.mcp(access, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202)
  const legacy = await t.mcp(access, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_latest_workout', arguments: {} } }, { 'mcp-protocol-version': '2025-06-18' })
  assert.equal(legacy.json.result.resultType, undefined)
  assert.equal(JSON.parse(legacy.json.result.content[0].text).workouts[0].date, '2026-12-21', 'the answer is also there as text')

  // 2026-07-28: no handshake, the version on every request.
  const meta = { 'io.modelcontextprotocol/protocolVersion': MODERN }
  const h = (method, name) => ({ 'mcp-protocol-version': MODERN, 'mcp-method': method, ...(name ? { 'mcp-name': name } : null) })
  const disc = await t.mcp(access, { jsonrpc: '2.0', id: 3, method: 'server/discover', params: { _meta: meta } }, h('server/discover'))
  assert.equal(disc.json.result.resultType, 'complete')
  assert.ok(disc.json.result.supportedVersions.includes(MODERN))
  const list = await t.mcp(access, { jsonrpc: '2.0', id: 4, method: 'tools/list', params: { _meta: meta } }, h('tools/list'))
  assert.equal(list.json.result.resultType, 'complete')
  assert.ok(list.json.result.ttlMs > 0)
  const call = await t.mcp(access, { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_latest_workout', arguments: {}, _meta: meta } }, h('tools/call', 'get_latest_workout'))
  assert.equal(call.json.result.resultType, 'complete')
  assert.equal(call.json.result.structuredContent.workouts[0].date, '2026-12-21')

  const mismatch = await t.mcp(access, { jsonrpc: '2.0', id: 6, method: 'tools/list', params: { _meta: meta } }, h('tools/call'))
  assert.equal(mismatch.status, 400)
  assert.equal(mismatch.json.error.code, -32020)
  const future = await t.mcp(access, { jsonrpc: '2.0', id: 7, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2099-01-01' } } }, { 'mcp-protocol-version': '2099-01-01' })
  assert.equal(future.status, 400)
  assert.equal(future.json.error.code, -32022)
  const unknown = await t.mcp(access, { jsonrpc: '2.0', id: 8, method: 'resources/list', params: { _meta: meta } }, h('resources/list'))
  assert.equal(unknown.status, 404)
  assert.equal(unknown.json.error.code, -32601)
  await t.store.close()
})

test('a request path lands on its route, and nothing else does', () => {
  assert.equal(routeOf('/mcp'), 'mcp')
  assert.equal(routeOf('/.well-known/oauth-protected-resource'), 'prm')
  assert.equal(routeOf('/.well-known/oauth-protected-resource/mcp'), 'prm/mcp')
  assert.equal(routeOf('/.well-known/oauth-authorization-server'), 'asm')
  assert.equal(routeOf('/api/assistant/link/sync'), 'link/sync')
  assert.equal(routeOf('/'), '')
  assert.equal(routeOf('/classic/'), '')
  assert.equal(routeOf('/settings'), '')
})

// ── the phone's side, against the same server ─────────────────

test('on the phone: nothing is sent before he links; after, each saved session follows; ending it stops everything — offline too', async () => {
  const t = await rig()
  const calls = []
  let online = true
  globalThis.location = { origin: ORIGIN }
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url))
    if (!online) throw new TypeError('offline')
    const route = String(url).replace(/^\/api\/assistant\//, '')
    const r = await t.server.handle({ method: init.method || 'GET', route, headers: {}, body: init.body ? JSON.parse(init.body) : null })
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => JSON.parse(r.body) }
  }
  localStorage.clear(); switchUser('default')
  const link = await import('../src/assistantLink/link.js')
  const rows = async () => Number((await t.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n)

  // Not linked: saving workouts sends nothing anywhere.
  link.noteSessions([session()], {})
  await new Promise(r => setTimeout(r, 30))
  assert.deepEqual(calls, [], 'no request before he links')
  assert.equal((await link.syncNow()).error, 'idle')

  // He links, «الحصص الجديدة بس»: only today's and later.
  const old = session({ id: 5, date: '2020-01-05T10:00:00' })
  const today = new Date()
  const fresh = session({ id: 6, date: today.toISOString() })
  link.noteSessions([fresh, old], {})
  assert.equal((await link.startLink({ history: false })).ok, true)
  await link.syncNow()
  assert.equal(await rows(), 1, 'the old session stayed on the phone')
  const saved = link.readLink()
  assert.ok(saved.key.length >= 40 && saved.id.startsWith('ml_'))
  assert.equal(saved.mcpUrl, `${ORIGIN}/mcp`)
  assert.ok(!calls.some(u => u.includes(saved.key) || u.includes(saved.id)), 'no key and no link id in any URL')

  // A second workout the same day follows on its own.
  link.noteSessions([session({ id: 7, date: today.toISOString() }), fresh, old], {})
  await link.syncNow()
  assert.equal(await rows(), 2)
  // …and one he deletes leaves the copy.
  link.noteSessions([fresh, old], {})
  await link.syncNow()
  assert.equal(await rows(), 1)

  // An assistant pairs with the code the app shows.
  const pair = await link.newPairCode()
  assert.match(pair.code, /^\d{9}$/)
  const c = await t.connect(pair.code)
  assert.equal((await t.tool(c.access, 'get_latest_workout')).out.count, 1)
  assert.deepEqual((await link.linkStatus()).assistants.map(a => a.name), ['ChatGPT'])

  // He ends it with no network: the phone stops at once and remembers to tell the server.
  online = false
  const ended = await link.endLink()
  assert.equal(ended.done, false)
  assert.equal(link.readLink(), null, 'the link is off the phone at once')
  assert.equal(link.readRevokes().length, 1)
  const before = calls.length
  link.noteSessions([session({ id: 8, date: today.toISOString() }), fresh], {})
  await new Promise(r => setTimeout(r, 30))
  assert.equal((await link.syncNow()).error, 'idle')
  assert.equal(calls.length, before, 'nothing is sent after he ends the link')

  // The network returns: the server drops the copy and the grant.
  online = true
  assert.deepEqual(await link.flushRevokes(), [])
  assert.equal(await rows(), 0)
  assert.equal((await t.tool(c.access, 'get_latest_workout')).status, 401)

  // A data wipe ends a link first, so no copy is left with nobody to end it.
  await link.startLink({ history: true })
  await link.syncNow()
  assert.equal(await rows(), 2)
  assert.equal(link.queueRevokeBeforeWipe(), true)
  for (const k of PER_USER_KEYS) localStorage.removeItem(k)
  assert.equal(link.readRevokes().length, 1, 'the wipe did not forget it')
  await link.flushRevokes()
  assert.equal(await rows(), 0)

  // Another user's link ends when that user is deleted.
  switchUser('u2')
  await link.startLink({ history: true })
  const theirs = link.readLink()
  switchUser('default')
  assert.equal(link.readLink(), null, 'a link belongs to the person who made it')
  assert.equal(link.queueRevokeBeforeWipe('u2'), true)
  await link.flushRevokes()
  assert.equal((await t.call('POST', 'link/status', { body: { link_id: theirs.id, device_key: theirs.key } })).status, 404)

  link.__resetForTests()
  await t.store.close()
})

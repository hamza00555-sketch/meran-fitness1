#!/usr/bin/env node
// End to end for «ربط المساعد», on this machine only, with made-up data.
//
//   VITE_ASSISTANT_LINK=1 npm run build && node tests/assistant-link.e2e.mjs
//   npm run build && ASSISTANT_LINK=off node tests/assistant-link.e2e.mjs
//
// The app is served with the link's server on one origin
// (scripts/assistant-link-dev.mjs); the store is the real schema.sql in
// an in-process Postgres. Nothing is created on any account and nothing
// leaves the machine.
//
// A stand-in plays the assistant: it does exactly what ChatGPT does with
// a custom MCP server that asks for OAuth — discovers the server from the
// 401, registers, opens Meran's consent page in its own browser, and
// calls the tools. It is NOT ChatGPT, and this run says nothing about
// whether Hamza's plan lets him add the server there.
//
// What it answers:
//   on   · the button is at الإعدادات › الخصوصية › ربط المساعد and nowhere else
//        · nothing is sent before he confirms
//        · a workout saved from the session screen reaches the assistant
//          with no step by hand, in the shared shape only
//        · today's plan and the days ahead reach it too (22 Dec 2026):
//          the day Home shows, its planned exercises, sets and reps, and
//          «done» once the session is saved — with his plan untouched
//        · «ابدأ التمرين» (28 Dec 2026): the press on Home reaches the
//          assistant as a running session — once — and its end after it;
//          with no network the workout starts all the same and the start
//          is said when the network is back
//        · «المساعد يطلب» (29 Dec 2026): the assistant may ask for a
//          change to his plan, today's weights or his settings — only
//          when he left that allowed on Meran's page — and nothing is
//          applied until he taps «وافق» on the request in the app; a
//          refused one, and one that no longer fits, change nothing
//        · «إلغاء الربط» stops the reading at once
//        · saving a workout is what it always was
//   off  · a build without the switch has no «الخصوصية» row and makes no
//          request to the link's server, ever

import { chromium, devices } from '/opt/node22/lib/node_modules/playwright/index.mjs'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { APP_VERSION, ACHIEVEMENTS, BUILT_IN_PLANS } from '../src/constants.js'
import { SHARED_KEYS, PLAN_KEYS, NOT_RECORDED, ACTIVE_KEYS } from '../server/assistant-link/shape.js'
import { startDevServer } from '../scripts/assistant-link-dev.mjs'

const MODE = process.env.ASSISTANT_LINK === 'off' ? 'off' : 'on'
const PORT = Number(process.env.PORT || 5331)
const OUT = process.env.OUT || '/tmp/meran-assistant-link-e2e'
mkdirSync(OUT, { recursive: true })
// Where the stand-in assistant takes its OAuth answer. Never served: the
// browser's request to it is caught and read.
const CALLBACK = 'http://127.0.0.1:5399/dot/callback'

const results = []
const ok = (name, cond, extra = '') => { results.push([name, !!cond, extra]); if (!cond) console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`) }

const dev = await startDevServer({ port: PORT, extraRedirects: [CALLBACK] })
const APP = `${dev.origin}/`
const browser = await chromium.launch()

const OLD = {
  id: Date.UTC(2026, 10, 3), date: new Date(2026, 10, 3, 18).toISOString(), duration: 2700, name: 'Pull — قديم',
  exercises: [{ id: 'o', muscle: 'Back', name: 'Lat Pulldown', sets: [{ weight: '55', reps: '10', done: true }] }],
}
// The plan he is on, at its second day (Pull): a ready-made one, as the app stores it once chosen.
const PLAN = { ...BUILT_IN_PLANS[0], startDate: '2026-01-01' }
const PLAN_AT = 1
const ACTIVE = () => ({
  id: Date.now() - 5 * 60000, date: new Date().toISOString(), name: 'Push — حصة وهمية', notes: 'ملاحظة خاصة ما تطلع',
  // Today's plan day, started from Home: what a planned session carries.
  planDayName: PLAN.weeklySchedule[PLAN_AT].name, planDayIndex: PLAN_AT, planId: PLAN.planId,
  exercises: [
    { id: 'a', muscle: 'Chest', name: 'Hammer Strength Machine Bench Press',
      sets: [{ weight: '75', reps: '12', done: false }, { weight: '75', reps: '12', done: false }] },
    { id: 'b', muscle: 'Shoulders', name: 'Machine Shoulder Press', sets: [{ weight: '40', reps: '12', done: false }] },
  ],
})
const SEED = {
  hf_sessions: [OLD], hf_profile: { name: 'حمزة', weight: 82 }, hf_onboarded: true, hf_pack_prompted: true,
  hf_seen_version: '2.2', meran_seen_version: APP_VERSION, hf_weights_reset_v2: true,
  hf_unlocked: ACHIEVEMENTS.map(a => a.id), hf_xp: 4200,
  hf_plan: PLAN, hf_plan_index: PLAN_AT,
}

async function phone() {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], timezoneId: 'Asia/Riyadh', locale: 'ar', serviceWorkers: 'block' })
  await ctx.route(u => u.pathname.startsWith('/pack/'), r => r.abort())
  await ctx.addInitScript((seed) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v))
  }, SEED)
  const page = await ctx.newPage()
  const errors = []
  const calls = []      // every request the app makes to the link's server
  page.on('pageerror', e => errors.push(String(e)))
  page.on('request', r => {
    const u = new URL(r.url())
    if (u.pathname.startsWith('/api/') || u.pathname === '/mcp' || u.pathname.startsWith('/.well-known/')) {
      calls.push({ method: r.method(), path: u.pathname + u.search, body: r.postData() })
    }
  })
  return { ctx, page, errors, calls }
}
const settle = (page, ms = 600) => page.waitForTimeout(ms)
const openSettings = async (page) => { await page.locator('button[aria-label="الإعدادات"]').first().click(); await settle(page) }
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)

// A workout saved the way he saves one: the session screen, set by set, then «إنهاء».
async function saveWorkout(page) {
  await page.evaluate((a) => localStorage.setItem('hf_active', JSON.stringify(a)), ACTIVE())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('[data-testid="session"]').waitFor({ timeout: 10000 })
  await settle(page, 700)
  const done = page.getByRole('button', { name: /تمّت المجموعة/ })
  for (let i = 0; i < 3; i++) {
    await done.click()
    await settle(page, 500)
    // The rest between sets, skipped the way he would.
    await page.evaluate(() => {
      const t = JSON.parse(localStorage.getItem('hf_rest_timer') || '{}')
      if (t.endsAt) { t.endsAt = Date.now() - 300; localStorage.setItem('hf_rest_timer', JSON.stringify(t)) }
    })
    await settle(page, 900)
    const ready = page.getByRole('button', { name: /جاهز/ })
    if (await ready.count()) { await ready.first().click().catch(() => {}); await settle(page, 500) }
  }
  // The last set asks «إنهاء الجلسة؟» by itself; either way, finish and save.
  await settle(page, 1500)
  const save = page.locator('.k-sheet').last().getByRole('button', { name: 'احفظ وأنهِ' })
  if (!(await save.count())) {
    await page.getByRole('button', { name: /^إنهاء$/ }).click()
    await settle(page, 400)
  }
  await page.locator('.k-sheet').last().getByRole('button', { name: 'احفظ وأنهِ' }).click()
  await page.getByTestId('session-summary').waitFor({ timeout: 8000 }).catch(() => {})
}

// ══ off: a build without the switch ═══════════════════════════
if (MODE === 'off') {
  const { ctx, page, errors, calls } = await phone()
  await page.goto(APP, { waitUntil: 'domcontentloaded' }); await settle(page, 1200)
  await openSettings(page)
  const rows = await page.evaluate(() => [...document.querySelectorAll('.st .k-row-title')].map(e => e.textContent.trim()))
  ok('off: Settings has no «الخصوصية» row', !rows.includes('الخصوصية'), rows.join(' | '))
  ok('off: and no «ربط المساعد» anywhere on it', !(await page.evaluate(() => document.body.innerText)).includes('ربط المساعد'))
  await saveWorkout(page)
  await settle(page, 3000)
  ok('off: a workout still saves', (await stored(page, 'hf_sessions')).length === 2)
  ok('off: the app never calls the link\'s server', calls.length === 0, JSON.stringify(calls))
  ok('off: nothing of the link is stored', await page.evaluate(() => Object.keys(localStorage).filter(k => /assistant/.test(k)).length) === 0)
  ok('off: no page errors', errors.length === 0, errors.join('; '))
  await ctx.close()
}

// ══ on: the whole link ════════════════════════════════════════
if (MODE === 'on') {
  const { ctx, page, errors, calls } = await phone()
  await page.goto(APP, { waitUntil: 'domcontentloaded' }); await settle(page, 1200)

  // ── where the button is ──
  const home = await page.evaluate(() => document.body.innerText)
  ok('place: nothing about the link on Home', !/ربط المساعد|الخصوصية/.test(home))
  await openSettings(page)
  ok('place: Settings shows «الخصوصية», not the link itself',
    await page.getByText('الخصوصية', { exact: true }).count() === 1 && !(await page.evaluate(() => document.body.innerText)).includes('ربط المساعد'))
  await page.getByText('الخصوصية', { exact: true }).click(); await settle(page)
  ok('place: الخصوصية › «ربط المساعد · مو مربوط»', /ربط المساعد/.test(await page.locator('.st').innerText()) && /مو مربوط/.test(await page.locator('.st').innerText()))
  await page.screenshot({ path: `${OUT}/1-privacy.png` })
  ok('quiet: opening Settings and الخصوصية calls nothing', calls.length === 0, JSON.stringify(calls))
  await page.getByText('ربط المساعد', { exact: true }).first().click(); await settle(page, 900)

  // ── not linked: what would be read, and a confirm before anything ──
  const before = await page.locator('.st').innerText()
  ok('page: says what is read — date, names, weights, sets and reps, his plan, and that he started a workout',
    ['تاريخ الحصة', 'أسماء التمارين', 'الأوزان ووحداتها', 'الجولات والعدّات', 'خطتك', 'تمرين اليوم أو راحة', 'بداية تمرينك', 'إنك بدأت ومتى'].every(t => before.includes(t)), before)
  ok('page: says it is read-only', /قراءة بس/.test(before) && /ما يعدّل ولا يحذف/.test(before))
  ok('page: «الحصص الجديدة بس» is the choice it opens with',
    await page.locator('[role="radio"][aria-checked="true"]').innerText().then(t => /الحصص الجديدة بس/.test(t)))
  ok('quiet: the page asked only whether the server is there', calls.every(c => c.method === 'GET' && c.path === '/api/assistant/health'), JSON.stringify(calls))
  await page.screenshot({ path: `${OUT}/2-not-linked.png`, fullPage: true })

  await page.getByTestId('al-start').click(); await settle(page, 500)
  ok('confirm: a sheet asks «تبدأ الربط؟» first, and names the plan with the sessions',
    await page.locator('.k-sheet').last().innerText().then(t => /تبدأ الربط؟/.test(t) && /خطتك/.test(t) && /بدأت تمرينك/.test(t)))
  ok('confirm: nothing has been sent yet', calls.every(c => c.path === '/api/assistant/health'), JSON.stringify(calls))
  await page.screenshot({ path: `${OUT}/3-confirm.png` })
  // «رجوع» leaves everything as it was.
  await page.locator('.k-sheet').last().getByRole('button', { name: 'رجوع' }).click(); await settle(page, 500)
  ok('confirm: «رجوع» starts nothing', (await stored(page, 'meran_assistant_link')) === null && calls.every(c => c.path === '/api/assistant/health'))
  await page.getByTestId('al-start').click(); await settle(page, 500)
  await page.locator('.k-sheet').last().getByRole('button', { name: 'ابدأ الربط' }).click()
  await page.getByTestId('al-url').waitFor({ timeout: 6000 })
  await settle(page, 2500)

  const link = await stored(page, 'meran_assistant_link')
  ok('link: started, from today on', !!link?.id && !!link?.since && link.mcpUrl === `${dev.origin}/mcp`, JSON.stringify({ ...link, key: '…' }))
  ok('link: the old session stayed on the phone', (await dev.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n === 0n
    || Number((await dev.store.db.query('select count(*) as n from meran_link.sessions')).rows[0].n) === 0)
  ok('link: the address shown is the server\'s /mcp', (await page.getByTestId('al-url').innerText()).trim() === `${dev.origin}/mcp`)
  ok('link: the key is in no URL and nowhere on the page',
    !calls.some(c => c.path.includes(link.key) || c.path.includes(link.id)) && !(await page.evaluate(() => document.body.innerText)).includes(link.key))

  // ── the stand-in assistant: discover, register, ask to sign in ──
  const H = { 'Content-Type': 'application/json' }
  const rpc = (token, message, headers = {}) => fetch(`${dev.origin}/mcp`, {
    method: 'POST', headers: { ...H, ...(token ? { Authorization: `Bearer ${token}` } : null), ...headers }, body: JSON.stringify(message),
  })
  const tool = async (token, name, args = {}) => {
    const r = await rpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
    const j = await r.json().catch(() => null)
    return { status: r.status, out: j?.result?.structuredContent, raw: j }
  }

  const first = await rpc(null, { jsonrpc: '2.0', id: 1, method: 'tools/list' })
  const www = first.headers.get('www-authenticate') || ''
  ok('assistant: without signing in it gets 401 and where to sign in', first.status === 401 && /resource_metadata="/.test(www), www)
  const prm = await (await fetch(/resource_metadata="([^"]+)"/.exec(www)[1])).json()
  const asm = await (await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json()
  ok('assistant: discovery names the sign-in, token and registration endpoints, PKCE S256',
    asm.authorization_endpoint && asm.token_endpoint && asm.registration_endpoint && asm.code_challenge_methods_supported.includes('S256'))
  const reg = await (await fetch(asm.registration_endpoint, { method: 'POST', headers: H,
    body: JSON.stringify({ client_name: 'الدوت (بديل للاختبار)', redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none' }) })).json()
  const verifier = randomBytes(32).toString('base64url')
  const state = randomBytes(8).toString('hex')
  const authUrl = new URL(asm.authorization_endpoint)
  for (const [k, v] of Object.entries({
    response_type: 'code', client_id: reg.client_id, redirect_uri: CALLBACK, state, scope: 'workouts.read changes.propose', resource: `${dev.origin}/mcp`,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  })) authUrl.searchParams.set(k, v)

  // Its browser — a different one from the phone, as ChatGPT's is.
  const desk = await browser.newContext({ viewport: { width: 1100, height: 800 }, locale: 'ar' })
  let landed = null
  await desk.route(u => u.href.startsWith(CALLBACK), (route) => { landed = new URL(route.request().url()); route.fulfill({ status: 200, contentType: 'text/html', body: '<p>ok</p>' }) })
  const consent = await desk.newPage()
  const consentErrors = []
  consent.on('pageerror', e => consentErrors.push(String(e)))
  await consent.goto(authUrl.toString(), { waitUntil: 'domcontentloaded' })
  const asked = await consent.locator('main').innerText()
  ok('consent: Meran\'s own page, in Arabic, names the assistant, says read-only, and lists the plan too',
    /الدوت \(بديل للاختبار\)/.test(asked) && /قراءة فقط/.test(asked) && /خطتك: تمرين اليوم أو راحة/.test(asked) && /بداية تمرينك: إنك بدأت ومتى/.test(asked) && await consent.evaluate(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ar'), asked)
  ok('consent: no token or key in its address', !/access_token|device_key|pair/.test(consent.url()))
  ok('consent: asking for changes is a separate tick he can take off, and it says nothing is applied without his approval in Meran',
    await consent.locator('#propose').isChecked() && /ويقترح تغييرات/.test(asked) && /ما ينطبق شي إلا لما توافق عليه في مران/.test(asked) && /ما يقدر يطلب شي على سجلك المحفوظ/.test(asked), asked)
  await consent.screenshot({ path: `${OUT}/5-consent.png` })

  // A wrong code is refused.
  await consent.locator('#code').fill('123456789')
  await consent.locator('#go').click()
  await consent.waitForFunction(() => document.getElementById('err').textContent.length > 0, null, { timeout: 5000 }).catch(() => {})
  ok('consent: a wrong code is refused, and nobody is sent back', /الرمز غلط/.test(await consent.locator('#err').innerText()) && landed === null)

  // The code from the app, typed on Meran's page.
  await page.getByText('اعرض رمز الربط').click()
  await page.getByTestId('al-code').waitFor({ timeout: 5000 })
  const code = (await page.getByTestId('al-code').innerText()).replace(/\D/g, '')
  ok('code: the app shows a nine-digit one-time code', /^\d{9}$/.test(code), code.replace(/\d/g, '•'))
  await page.screenshot({ path: `${OUT}/4-linked-code.png`, fullPage: true })
  await consent.locator('#code').fill(code)
  await consent.locator('#go').click()
  await consent.waitForURL(u => u.href.startsWith(CALLBACK), { timeout: 8000 }).catch(() => {})
  ok('consent: «اسمح» sends the assistant back with a code, its state and the issuer',
    landed?.searchParams.get('code')?.length > 20 && landed.searchParams.get('state') === state && landed.searchParams.get('iss') === dev.origin, String(landed))
  ok('consent: no page errors', consentErrors.length === 0, consentErrors.join('; '))

  const tok = await (await fetch(asm.token_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: landed.searchParams.get('code'), client_id: reg.client_id, redirect_uri: CALLBACK, code_verifier: verifier }) })).json()
  ok('assistant: signed in', !!tok.access_token && tok.token_type === 'Bearer' && tok.scope === 'workouts.read changes.propose', JSON.stringify([Object.keys(tok), tok.scope]))

  const list = await (await rpc(tok.access_token, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()
  const FILES = ['propose_plan_edit', 'propose_new_plan', 'propose_today_weights', 'propose_settings', 'withdraw_change_request']
  ok('assistant: five tools that read, five that file or take back a request, and one that reads how its requests ended',
    list.result.tools.map(t => t.name).join() === 'get_latest_workout,list_workouts_since,get_today_plan,get_upcoming_schedule,get_active_workout,propose_plan_edit,propose_new_plan,propose_today_weights,propose_settings,list_change_requests,withdraw_change_request'
    && list.result.tools.every(t => t.annotations.readOnlyHint === !FILES.includes(t.name) && t.annotations.destructiveHint === false), list.result.tools.map(t => `${t.name}:${t.annotations.readOnlyHint}`).join())
  const empty = await tool(tok.access_token, 'get_latest_workout')
  ok('assistant: nothing to read yet — the old session was not shared', empty.status === 200 && empty.out.count === 0, JSON.stringify(empty.out))

  // The app now shows who is linked.
  await page.waitForFunction(() => /مربوط/.test(document.querySelector('.st')?.innerText || '') && /الدوت/.test(document.querySelector('.st')?.innerText || ''), null, { timeout: 12000 }).catch(() => {})
  ok('app: shows the assistant as linked', /الدوت \(بديل للاختبار\)/.test(await page.locator('.st').innerText()))

  // ── today's plan and the days ahead, as the app itself shows them ──
  const planDay = PLAN.weeklySchedule[PLAN_AT]
  const planBefore = await page.evaluate(() => [localStorage.getItem('hf_plan'), localStorage.getItem('hf_plan_index'), localStorage.getItem('hf_recovery'), localStorage.getItem('hf_exercise_subs')])
  let plan = null
  for (let i = 0; i < 16 && plan?.plan_status !== 'current'; i++) { await settle(page, 400); plan = (await tool(tok.access_token, 'get_today_plan')).out }
  const riyadhToday = new Date(Date.now()).toISOString().slice(0, 10)       // Riyadh's day turns at 03:00 = midnight UTC
  ok('plan: the phone sent it by itself, and today is read by Riyadh\'s clock', plan?.plan_status === 'current' && plan.date === riyadhToday && plan.timezone === 'Asia/Riyadh', JSON.stringify(plan).slice(0, 300))
  ok('plan: today is a workout, not done yet — the plan day he is on', plan?.kind === 'workout' && plan.done === false && plan.workout?.name === planDay.name, JSON.stringify([plan?.kind, plan?.done, plan?.workout?.name]))
  ok('plan: its exercises, in the plan\'s order, with the Arabic names',
    plan?.workout?.exercises.map(e => e.name).join() === planDay.exercises.map(e => e.name).join() && plan.workout.exercises.every(e => /[\u0600-\u06FF]/.test(e.name_ar || '')),
    JSON.stringify(plan?.workout?.exercises.map(e => e.name)))
  ok('plan: sets from the plan, and the reps he aims for (his Settings: 12 to 15)',
    plan?.workout?.exercises.map(e => e.sets).join() === planDay.exercises.map(e => e.sets || 3).join() && plan.workout.exercises.every(e => e.reps_min === 12 && e.reps_max === 15),
    JSON.stringify(plan?.workout?.exercises.map(e => [e.sets, e.reps_min, e.reps_max])))
  // The same day Home shows: its word on the stage.
  await page.goto(APP, { waitUntil: 'domcontentloaded' }); await settle(page, 1500)
  const homeNow = await page.locator('.hm').innerText()
  ok('plan: the kind of workout is the word Home prints for today', !!plan?.workout?.name_ar && homeNow.includes(plan.workout.name_ar), `${plan?.workout?.name_ar} · ${homeNow.slice(0, 160)}`)
  const ahead = (await tool(tok.access_token, 'get_upcoming_schedule')).out
  ok('plan: the days ahead — seven, dated from tomorrow, each a workout or a rest',
    ahead?.count === 7 && ahead.days.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date) && ['workout', 'rest'].includes(d.kind)) && ahead.days[0].date > plan.date
    && ahead.days.some(d => d.kind === 'rest') && ahead.days.filter(d => d.kind === 'workout').every(d => d.workout?.exercises.length > 0),
    JSON.stringify(ahead?.days.map(d => [d.date, d.kind, d.workout?.name])))
  // A client that kept the list of tools it took when it linked (the first two) reads the same plan from the tool it has.
  const viaLatest = (await tool(tok.access_token, 'get_latest_workout')).out
  const todayAgain = (await tool(tok.access_token, 'get_today_plan')).out
  const weekAgain = (await tool(tok.access_token, 'get_upcoming_schedule', { days: 7 })).out
  ok('plan: get_latest_workout itself carries today\'s plan and the next seven days — the plan tools\' own answers',
    viaLatest?.count === 0 && JSON.stringify(viaLatest.today_plan) === JSON.stringify(todayAgain) && JSON.stringify(viaLatest.upcoming_schedule) === JSON.stringify(weekAgain)
    && viaLatest.today_plan.kind === 'workout' && viaLatest.today_plan.workout?.name === planDay.name && viaLatest.upcoming_schedule.count === 7,
    JSON.stringify(viaLatest).slice(0, 300))
  ok('plan: the next workouts follow the plan\'s order', ahead?.days.filter(d => d.kind === 'workout').slice(0, 2).map(d => d.workout.name).join('|')
    === [2, 3].map(i => PLAN.weeklySchedule[i % PLAN.weeklySchedule.length].name).join('|'))
  const planWire = calls.filter(c => c.path === '/api/assistant/link/sync' && c.body).map(c => JSON.parse(c.body).plan).filter(Boolean)
  const strayKeys = []
  for (const sent of planWire) {
    for (const k of Object.keys(sent)) if (!PLAN_KEYS.plan.includes(k)) strayKeys.push(k)
    for (const d of sent.days) {
      for (const k of Object.keys(d)) if (!PLAN_KEYS.day.includes(k)) strayKeys.push(k)
      for (const k of Object.keys(d.workout || {})) if (!PLAN_KEYS.workout.includes(k)) strayKeys.push(k)
      for (const e of d.workout?.exercises || []) for (const k of Object.keys(e)) if (!PLAN_KEYS.exercise.includes(k)) strayKeys.push(k)
    }
  }
  ok('plan: what left the phone is the plan\'s days and nothing else — no weights, no rest seconds, no name',
    planWire.length >= 1 && strayKeys.length === 0 && !/"weight"|restSeconds|حمزة|"82"|planId|startDate/.test(JSON.stringify(planWire)), strayKeys.join())
  ok('plan: reading it changed nothing he stored — plan, place in it, rest settings, swaps',
    JSON.stringify(await page.evaluate(() => [localStorage.getItem('hf_plan'), localStorage.getItem('hf_plan_index'), localStorage.getItem('hf_recovery'), localStorage.getItem('hf_exercise_subs')])) === JSON.stringify(planBefore))

  // ── «المساعد يطلب»: a change asked for, and nothing applied until he says so ──
  const reqCalls = () => calls.filter(c => /^\/api\/assistant\/link\/requests/.test(c.path))
  const nudge = async () => { await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await settle(page, 900) }   // he comes back to the app
  const mine = async () => (await tool(tok.access_token, 'list_change_requests', { limit: 30 })).out
  const sheet = page.locator('[data-testid="ar-request"]')
  const firstEx = planDay.exercises[0]
  const planStored = () => stored(page, 'hf_plan')
  const row0 = async () => (await planStored()).weeklySchedule[PLAN_AT].exercises[0]
  const wasPlan = JSON.stringify(await planStored())

  const filed = await tool(tok.access_token, 'propose_plan_edit', { note: 'نزيد مجموعة ونطوّل الراحة', changes: [
    { op: 'set_sets', day: planDay.name, exercise: firstEx.name, sets: (firstEx.sets || 3) + 1 },
    { op: 'set_rest', day: planDay.name, exercise: firstEx.name, rest_seconds: 150 },
  ] })
  ok('ask: the assistant files a change to the plan, and is told it is waiting — not done', filed.out?.request?.status === 'pending' && /waiting for the user's approval in the Meran app/.test(filed.out.message), JSON.stringify(filed.raw).slice(0, 300))
  ok('ask: filing it changed nothing on the phone', JSON.stringify(await planStored()) === wasPlan)
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  const card = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('ask: the request comes up in the app by itself, naming who asks and showing its note', (await sheet.count()) === 1 && /الدوت \(بديل للاختبار\) يطلب/.test(card) && /نزيد مجموعة ونطوّل الراحة/.test(card) && /تعديل على خطتك/.test(card), card)
  ok('ask: it says exactly what would change, before → after', new RegExp(`المجموعات ${firstEx.sets || 3} ← ${(firstEx.sets || 3) + 1}`).test(card) && /الراحة \d+ ث ← 150 ث/.test(card) && /ما يتغيّر شي إلا لو ضغطت «وافق»/.test(card), card)
  await page.screenshot({ path: `${OUT}/7-request.png` })
  ok('ask: still nothing changed while it waits', JSON.stringify(await planStored()) === wasPlan && (await mine()).requests[0].status === 'pending')
  // «بعدين»: it keeps waiting, and is found on the link page.
  await page.getByTestId('ar-later').click(); await settle(page, 600)
  await nudge()
  ok('later: «بعدين» puts it away without answering, and it is not pushed at him again', (await sheet.count()) === 0 && JSON.stringify(await planStored()) === wasPlan && (await mine()).requests[0].status === 'pending')
  await openSettings(page)
  await page.getByText('الخصوصية', { exact: true }).click(); await settle(page)
  await page.getByText('ربط المساعد', { exact: true }).first().click(); await settle(page, 1500)
  const linkPage = await page.locator('.st').innerText()
  ok('later: it waits under «طلبات المساعد» on the link page', /طلبات المساعد/.test(linkPage) && /تعديلات على خطتك/.test(linkPage) && /ما ينطبق شي بدونها/.test(linkPage), linkPage)
  await page.screenshot({ path: `${OUT}/8-requests-list.png`, fullPage: true })
  await page.getByText('2 تعديلات على خطتك').click(); await settle(page, 700)
  ok('later: tapping it opens the same request', (await sheet.count()) === 1)
  // «وافق»: applied — exactly what was shown, nothing else.
  await page.getByTestId('ar-approve').click(); await settle(page, 1200)
  const after0 = await row0()
  const nowPlan = await planStored()
  const others = (p) => JSON.stringify(p.weeklySchedule.map((d, i) => (i === PLAN_AT ? { ...d, exercises: d.exercises.slice(1) } : d)))
  ok('approve: «وافق» applies it — the sets and the rest as shown', after0.sets === (firstEx.sets || 3) + 1 && after0.restSeconds === 150 && after0.name === firstEx.name, JSON.stringify(after0))
  ok('approve: and nothing else of his plan moved — not another row, not the day he is on', others(nowPlan) === others(JSON.parse(wasPlan)) && (await stored(page, 'hf_plan_index')) === PLAN_AT && (await stored(page, 'hf_sessions')).length === 1)
  let told = null
  for (let i = 0; i < 12 && told?.status !== 'applied'; i++) { await settle(page, 300); told = (await mine()).requests[0] }
  ok('approve: the assistant reads that he approved it — from the new tool and from the one it always had', told?.status === 'applied'
    && (await tool(tok.access_token, 'get_latest_workout')).out.change_requests.requests[0].status === 'applied', JSON.stringify(told).slice(0, 200))

  // A request that does not fit his plan: it says so, cannot be approved, and goes back with the reason.
  await page.goto(APP, { waitUntil: 'domcontentloaded' }); await settle(page, 1500)
  const planNow = JSON.stringify(await planStored())
  await tool(tok.access_token, 'propose_plan_edit', { changes: [{ op: 'remove', day: 'Arms', exercise: 'Barbell Curl' }] })
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  const misfit = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('misfit: a request his plan cannot take says why, and offers no «وافق»', /ما ينطبق زي ما هو/.test(misfit) && /ما فيها يوم باسم «Arms»/.test(misfit) && (await page.getByTestId('ar-approve').count()) === 0, misfit)
  await page.getByTestId('ar-return').click(); await settle(page, 1200)
  const back2 = (await mine()).requests[0]
  ok('misfit: sent back, the assistant reads why — and the plan is as it was', back2.status === 'failed' && /no day named "Arms"/.test(back2.reason || '') && JSON.stringify(await planStored()) === planNow, JSON.stringify(back2).slice(0, 200))

  // «ارفض»: nothing changes. Then the same asked again and approved: his Settings' reps.
  const repsBefore = JSON.stringify(await stored(page, 'hf_rep_target'))
  await tool(tok.access_token, 'propose_settings', { rep_target: { min: 8, max: 12 } })
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  const setCard = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('settings: the request shows his reps before → after', /العدّات العامة/.test(setCard) && /12–15 ← 8–12/.test(setCard), setCard)
  await page.getByTestId('ar-reject').click(); await settle(page, 1200)
  ok('reject: «ارفض» changes nothing, and the assistant reads that he refused', JSON.stringify(await stored(page, 'hf_rep_target')) === repsBefore && (await mine()).requests[0].status === 'rejected')
  await tool(tok.access_token, 'propose_settings', { rep_target: { min: 8, max: 12 } })
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  await page.getByTestId('ar-approve').click(); await settle(page, 1200)
  const repsAfter = await stored(page, 'hf_rep_target')
  ok('settings: approved, his rep target is the one asked — as Settings itself writes it', repsAfter?.id === 'muscle' && repsAfter.base === 8 && repsAfter.top === 12 && (await mine()).requests[0].status === 'applied', JSON.stringify(repsAfter))
  await tool(tok.access_token, 'propose_settings', { rep_target: { min: 12, max: 15 } })
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  await page.getByTestId('ar-approve').click(); await settle(page, 1200)
  ok('settings: and back again the same way (the rest of this run expects 12 to 15)', (await stored(page, 'hf_rep_target'))?.base === 12)
  // Weights for today, asked for and approved before he starts: they wait for the session.
  await tool(tok.access_token, 'propose_today_weights', { exercises: [{ name: firstEx.name, weight: 70, reps: 10 }] })
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  const prepCard = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('prep: weights asked before he starts say they wait for today\'s session', /70 كجم × 10 عدّة/.test(prepCard) && /تنحط على مجموعاتك لما تبدأ تمرين اليوم/.test(prepCard), prepCard)
  await page.getByTestId('ar-approve').click(); await settle(page, 1200)
  const prep = await stored(page, 'meran_assistant_prep')
  ok('prep: approved, they are kept for today — and no session was started for him', prep?.items?.[0]?.weight === 70 && prep.items[0].reps === 10 && (await stored(page, 'hf_active')) === null && (await mine()).requests[0].status === 'applied', JSON.stringify(prep))
  const reqWire = reqCalls().filter(c => c.body).map(c => JSON.parse(c.body))
  ok('wire: what the phone sends about requests is its key, the request\'s id and how it ended — nothing of his data',
    reqWire.length > 0 && reqWire.every(b => Object.keys(b).every(k => ['link_id', 'device_key', 'id', 'status', 'result'].includes(k))) && !/hf_|sessions|weight|حمزة/.test(JSON.stringify(reqWire.map(b => ({ ...b, device_key: '', link_id: '' })))),
    JSON.stringify(reqWire.map(b => Object.keys(b))).slice(0, 300))

  // His plan from here on is the one he approved above (one more set on the first exercise, a longer rest).
  const planApproved = JSON.stringify(await planStored())
  const dayApproved = JSON.parse(planApproved).weeklySchedule[PLAN_AT]

  // ── «ابدأ التمرين»: the assistant can see that he has started ──
  const activeSent = () => calls.filter(c => c.path === '/api/assistant/link/sync' && c.body).map(c => JSON.parse(c.body).active).filter(Boolean)
  const seeActive = async (want) => {
    let a = null
    for (let i = 0; i < 28 && !want(a); i++) { await settle(page, 250); a = (await tool(tok.access_token, 'get_active_workout')).out }
    return a
  }
  const idle = (await tool(tok.access_token, 'get_active_workout')).out
  ok('start: before he starts, nothing is reported as running', idle?.status === 'none' && idle.in_progress === null && activeSent().length === 0, JSON.stringify(idle))
  await page.getByRole('button', { name: 'ابدأ التمرين' }).first().click()
  await page.locator('[data-testid="session"]').waitFor({ timeout: 10000 })
  const running = await stored(page, 'hf_active')
  ok('prep: the weights he approved are on the sets of the session he starts', running?.exercises?.[0]?.sets?.length > 0 && running.exercises[0].sets.every(x => x.weight === '70' && x.reps === '10' && !x.done)
    && running.exercises.slice(1).every(e => e.sets.every(x => x.weight !== '70')), JSON.stringify(running?.exercises?.[0]?.sets))
  ok('start: the press opens the session, as it always did', !!running?.id && running.planDayName === planDay.name && running.exercises.length === planDay.exercises.length)
  const act = await seeActive(a => a?.status === 'active')
  ok('start: the assistant sees a session running — by itself, within seconds', act?.status === 'active' && act.in_progress === true && act.session_id === String(running.id), JSON.stringify(act).slice(0, 300))
  ok('start: when it started, by Riyadh\'s clock and Meran\'s day', /\+03:00$/.test(act?.started_at || '') && Math.abs(Date.parse(act.started_at) - running.id) < 5000 && act.date === riyadhToday && act.timezone === 'Asia/Riyadh' && act.minutes_since_start === 0,
    JSON.stringify([act?.started_at, act?.date, act?.minutes_since_start]))
  ok('start: the session\'s workout — today\'s plan day as he approved it: its exercises, sets and target reps',
    act?.workout?.name === planDay.name && act.workout.exercises.map(e => e.name).join() === planDay.exercises.map(e => e.name).join()
    && act.workout.exercises.map(e => e.sets).join() === dayApproved.exercises.map(e => e.sets || 3).join() && act.workout.exercises[0].sets === (firstEx.sets || 3) + 1
    && act.workout.exercises.every(e => e.reps_min === 12 && e.reps_max === 15),
    JSON.stringify(act?.workout).slice(0, 300))
  const viaOld = (await tool(tok.access_token, 'get_latest_workout')).out
  ok('start: the same inside get_latest_workout, for a client that only has the tools it linked with',
    viaOld?.active_workout?.status === 'active' && viaOld.active_workout.session_id === act.session_id && JSON.stringify(viaOld.active_workout.workout) === JSON.stringify(act.workout) && viaOld.count === 0,
    JSON.stringify(viaOld?.active_workout).slice(0, 200))
  const startWire = activeSent()
  const strayActive = []
  for (const a of startWire) {
    for (const k of Object.keys(a)) if (!ACTIVE_KEYS.active.includes(k)) strayActive.push(k)
    for (const k of Object.keys(a.workout || {})) if (!ACTIVE_KEYS.workout.includes(k)) strayActive.push(k)
    for (const e of a.workout?.exercises || []) for (const k of Object.keys(e)) if (!ACTIVE_KEYS.exercise.includes(k)) strayActive.push(k)
  }
  ok('start: said once, and what left the phone is the start and its exercises — no weights, no name, nothing else',
    startWire.length === 1 && strayActive.length === 0 && !/"weight"|deload|حمزة|"82"|planId|restSeconds/.test(JSON.stringify(startWire)), `${startWire.length} · ${strayActive.join()}`)
  ok('start: his running session on the phone is as the app made it', JSON.stringify(await stored(page, 'hf_active')) === JSON.stringify(running))
  // He has started, so the assistant sends today's weights: they wait for «وافق», then land on the sets not done yet.
  const liveBefore = await stored(page, 'hf_active')
  const target = liveBefore.exercises[0]
  await tool(tok.access_token, 'propose_today_weights', { note: 'ابدأ بهذي', exercises: [{ name: target.name, weight: 77.5, reps: 9 }, { name: 'Not In This Session', weight: 20 }] })
  await sheet.waitFor({ timeout: 16000 }).catch(() => {})       // no nudge: during a session the app looks by itself every few seconds
  const wCard = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('weights: the request comes up over the session by itself, with the weight and reps asked', /أوزان حصة اليوم/.test(wCard) && /77\.5 كجم × 9 عدّة/.test(wCard) && /ما تنطبق على: «Not In This Session»/.test(wCard), wCard)
  ok('weights: nothing is written on his sets before he approves', JSON.stringify(await stored(page, 'hf_active')) === JSON.stringify(liveBefore))
  await page.screenshot({ path: `${OUT}/9-weights-request.png` })
  await page.getByTestId('ar-approve').click(); await settle(page, 1200)
  const liveAfter = await stored(page, 'hf_active')
  ok('weights: approved, every set not done yet has them — and the other exercises are untouched',
    liveAfter.exercises[0].sets.every(x => x.weight === '77.5' && x.reps === '9' && !x.done) && JSON.stringify(liveAfter.exercises.slice(1)) === JSON.stringify(liveBefore.exercises.slice(1)) && liveAfter.id === liveBefore.id,
    JSON.stringify(liveAfter.exercises[0].sets))
  const wTold = (await mine()).requests[0]
  ok('weights: the assistant reads that it was applied, and to how many', wTold.status === 'applied' && /Applied to 1 of 2 exercises/.test(wTold.reason || ''), JSON.stringify(wTold).slice(0, 240))
  Object.assign(running, liveAfter)
  // The app reopened mid-session says nothing more.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('[data-testid="session"]').waitFor({ timeout: 10000 })
  await settle(page, 2500)
  ok('start: reopening the app mid-session does not say it again', activeSent().length === 1 && (await tool(tok.access_token, 'get_active_workout')).out.session_id === String(running.id), String(activeSent().length))
  // He drops it («إلغاء التمرين»): the assistant sees it ended with nothing saved.
  await page.getByRole('button', { name: 'خيارات التمرين' }).click(); await settle(page, 500)
  await page.locator('.k-sheet').last().getByRole('button', { name: /إلغاء التمرين/ }).click(); await settle(page, 600)
  await page.locator('.k-sheet').last().getByRole('button', { name: 'احذف الجلسة' }).click()
  const dropped = await seeActive(a => a?.status === 'cancelled')
  ok('cancel: a session dropped reads as ended, nothing saved', dropped?.status === 'cancelled' && dropped.in_progress === false && dropped.session_id === String(running.id) && /\+03:00$/.test(dropped.ended_at || '') && dropped.workout === null
    && (await stored(page, 'hf_sessions')).length === 1 && (await stored(page, 'hf_active')) === null, JSON.stringify(dropped).slice(0, 200))
  ok('cancel: said once', activeSent().map(a => a.status).join() === 'active,cancelled', activeSent().map(a => a.status).join())
  ok('cancel: a session he backed out of is not a workout he finished', dropped?.last_finished === null && (await tool(tok.access_token, 'get_latest_workout')).out.active_workout.last_finished === null, JSON.stringify(dropped?.last_finished))

  // No network: the workout starts all the same, and the start is said when the network is back.
  await ctx.setOffline(true)
  await page.getByRole('button', { name: 'ابدأ التمرين' }).first().click()
  await page.locator('[data-testid="session"]').waitFor({ timeout: 10000 })
  const offline = await stored(page, 'hf_active')
  await settle(page, 1800)
  ok('offline: with no network the workout starts as usual', !!offline?.id && offline.id !== running.id && offline.exercises.length === planDay.exercises.length && errors.length === 0, errors.join('; '))
  ok('offline: and the server has heard nothing of it', (await tool(tok.access_token, 'get_active_workout')).out.status === 'cancelled')
  await ctx.setOffline(false)
  const back = await seeActive(a => a?.status === 'active')
  ok('offline: back online, the start is said by itself', back?.status === 'active' && back.session_id === String(offline.id) && back.workout?.name === planDay.name, JSON.stringify(back).slice(0, 200))

  // ── a workout saved in Meran reaches it with no step by hand ──
  const syncsBefore = calls.filter(c => c.path === '/api/assistant/link/sync').length
  await saveWorkout(page)
  let got = null
  for (let i = 0; i < 24 && !got; i++) {
    await settle(page, 500)
    const r = await tool(tok.access_token, 'get_latest_workout')
    if (r.out?.count === 1) got = r.out.workouts[0]
  }
  ok('fetch: the workout saved in the app is read by the assistant, nothing sent by hand', !!got, JSON.stringify(got))
  const sessions = await stored(page, 'hf_sessions')
  ok('save: the session saved as it always does', sessions.length === 2 && sessions[0].exercises.length === 2 && sessions[0].exercises[0].sets.every(s => s.done), JSON.stringify(sessions[0]).slice(0, 200))
  if (got) {
    ok('fetch: its date is today', got.date === link.since, `${got.date} vs ${link.since}`)
    ok('fetch: exercise names, with the Arabic one', got.exercises.map(e => e.name).join() === 'Hammer Strength Machine Bench Press,Machine Shoulder Press' && /[\u0600-\u06FF]/.test(got.exercises[0].name_ar || ''), JSON.stringify(got.exercises.map(e => [e.name, e.name_ar])))
    ok('fetch: sets, weights with their unit, reps',
      JSON.stringify(got.exercises[0].sets) === JSON.stringify([{ weight: 75, unit: 'kg', reps: 12 }, { weight: 75, unit: 'kg', reps: 12 }])
      && JSON.stringify(got.exercises[1].sets) === JSON.stringify([{ weight: 40, unit: 'kg', reps: 12 }]), JSON.stringify(got.exercises.map(e => e.sets)))
    ok('fetch: energy, difficulty and notes are named and null — the app records none', NOT_RECORDED.every(k => k in got && got[k] === null), JSON.stringify(NOT_RECORDED.map(k => got[k])))
    const extra = []
    for (const k of Object.keys(got)) if (!SHARED_KEYS.workout.includes(k) && !NOT_RECORDED.includes(k)) extra.push(k)
    for (const e of got.exercises) {
      for (const k of Object.keys(e)) if (!SHARED_KEYS.exercise.includes(k)) extra.push(k)
      for (const s of e.sets) for (const k of Object.keys(s)) if (!SHARED_KEYS.set.includes(k)) extra.push(k)
    }
    ok('fetch: and nothing else', extra.length === 0, extra.join())
  }
  const sent = calls.filter(c => c.path === '/api/assistant/link/sync').slice(syncsBefore)
  ok('sync: the app sent it by itself, once the session was saved', sent.length >= 1, String(sent.length))
  const wire = sent.map(c => c.body).join('')
  ok('sync: his name, his weight, the note and the session title never left the phone',
    !/حمزة|ملاحظة خاصة|حصة وهمية|"notes"|"duration"|"muscle"|"82"/.test(wire), wire.slice(0, 300))
  // Today's plan now says done — and it is still the day he trained, not the next one.
  let after = null
  for (let i = 0; i < 16 && !(after?.done === true && after?.plan_status === 'current'); i++) { await settle(page, 400); after = (await tool(tok.access_token, 'get_today_plan')).out }
  ok('plan: once the session is saved, today reads done — same workout', after?.kind === 'workout' && after.done === true && after.workout?.name === planDay.name, JSON.stringify([after?.kind, after?.done, after?.workout?.name]))
  const latestAfter = (await tool(tok.access_token, 'get_latest_workout')).out
  ok('plan: and get_latest_workout shows the session with «done» beside it', latestAfter?.count === 1 && latestAfter.today_plan?.done === true && latestAfter.today_plan.workout?.name === planDay.name, JSON.stringify(latestAfter?.today_plan).slice(0, 200))
  ok('plan: the app moved to its next day by itself, as it always does', (await stored(page, 'hf_plan_index')) === PLAN_AT + 1 && JSON.stringify(await stored(page, 'hf_plan')) === planApproved)
  const aheadAfter = (await tool(tok.access_token, 'get_upcoming_schedule', { days: 14 })).out
  ok('plan: and the days ahead still start with the workout after it', aheadAfter?.count === 14 && aheadAfter.days.find(d => d.kind === 'workout')?.workout.name === PLAN.weeklySchedule[(PLAN_AT + 1) % PLAN.weeklySchedule.length].name,
    JSON.stringify(aheadAfter?.days.slice(0, 4).map(d => [d.kind, d.workout?.name])))
  // …and the running session reads as finished, by the same id the saved session has.
  const ended = await seeActive(a => a?.status === 'finished')
  ok('finish: once saved, the session reads as ended — finished, not running',
    ended?.status === 'finished' && ended.in_progress === false && ended.session_id === String(sessions[0].id) && Date.parse(ended.ended_at) >= Date.parse(ended.started_at)
    && (await tool(tok.access_token, 'get_latest_workout')).out.active_workout.status === 'finished', JSON.stringify(ended).slice(0, 200))
  ok('finish: «احفظ وأنهِ» — and only that — names it as the workout he finished, in the tool the assistant already has',
    ended?.last_finished?.session_id === String(sessions[0].id) && /\+03:00$/.test(ended.last_finished.ended_at || '') && ended.last_finished.date === riyadhToday
    && (await tool(tok.access_token, 'get_latest_workout')).out.active_workout.last_finished?.session_id === String(sessions[0].id), JSON.stringify(ended?.last_finished))
  ok('finish: its start and its end were each said once', activeSent().filter(a => a.id === String(sessions[0].id)).map(a => a.status).join() === 'active,finished', activeSent().map(a => `${a.id}:${a.status}`).join(' '))
  const since = await tool(tok.access_token, 'list_workouts_since', { since: '2000-01-01' })
  ok('fetch: «since» a date returns the same one session — the old one is not there', since.out.count === 1 && since.out.workouts[0].date === link.since, JSON.stringify(since.out.workouts.map(w => w.date)))
  const today = await tool(tok.access_token, 'list_workouts_since', { since: link.since })
  ok('fetch: «since» today returns it too', today.out.count === 1)
  ok('read-only: asking it to delete or change is not a thing it can do',
    (await tool(tok.access_token, 'delete_workout', { date: link.since })).raw?.error?.code === -32602
    && (await (await fetch(`${dev.origin}/api/assistant/link/revoke`, { method: 'POST', headers: H, body: JSON.stringify({ link_id: link.id, device_key: tok.access_token }) })).status) === 403)

  // ── the other things he may approve: each lands where the app's own screens put it ──
  await page.goto(APP, { waitUntil: 'domcontentloaded' }); await settle(page, 1500)
  for (const name of ['تم', 'كمّل', 'تمام']) {
    const b = page.getByRole('button', { name, exact: true })
    if (await b.count()) { await b.first().click().catch(() => {}); await settle(page, 600) }
  }
  const approveNext = async (file) => {
    await file()
    await nudge()
    await sheet.waitFor({ timeout: 8000 }).catch(() => {})
    const words = await page.locator('.k-sheet').last().innerText().catch(() => '')
    if (await page.getByTestId('ar-approve').count()) { await page.getByTestId('ar-approve').click(); await settle(page, 1200) }
    return words
  }
  const idxBefore = await stored(page, 'hf_plan_index')
  const skipWords = await approveNext(() => tool(tok.access_token, 'propose_settings', { skip_today: true }))
  ok('skip: approved, the plan moves on one day — and the sheet said the streak still wants today', (await stored(page, 'hf_plan_index')) === idxBefore + 1 && /الستريك يبقى يبي تمرين اليوم/.test(skipWords), skipWords)
  const deloadWords = await approveNext(() => tool(tok.access_token, 'propose_settings', { deload: { action: 'start', days: 7, percent: 40 } }))
  const rec1 = await stored(page, 'hf_recovery')
  ok('deload: approved, a deload starts as Settings starts one — seven days, forty percent', rec1?.deload?.pct === 40 && !!rec1.deload.from && /يبدأ ديلود/.test(deloadWords) && /7 أيام/.test(deloadWords), JSON.stringify(rec1?.deload))
  await approveNext(() => tool(tok.access_token, 'propose_settings', { deload: { action: 'end' } }))
  const rec2 = await stored(page, 'hf_recovery')
  ok('deload: and ends the same way — with the app\'s own closing screen', !rec2?.deload && (rec2.deloadHistory || []).length === 1 && (await page.getByTestId('deload-end').count()) === 1, JSON.stringify([rec2?.deload, rec2?.deloadHistory]))
  // A request waits its turn: it does not come up over another screen of the app's.
  await tool(tok.access_token, 'propose_settings', { days_per_week: 4 })
  await nudge(); await settle(page, 1200)
  ok('wait: a request does not come up over the app\'s own closing screen', (await sheet.count()) === 0 && (await page.getByTestId('deload-end').count()) === 1)
  await page.getByRole('button', { name: 'يلا نكمل' }).click(); await settle(page, 900)
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  const daysWords = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('wait: and comes up once that screen is closed', (await sheet.count()) === 1 && /أيام التمرين بالأسبوع/.test(daysWords), daysWords)
  await page.getByTestId('ar-approve').click(); await settle(page, 1200)
  const rec3 = await stored(page, 'hf_recovery')
  ok('days: approved, four days a week from today — his one free change, said so, the streak kept', rec3?.daysPerWeek === 4 && rec3.lastSettingsChangeAt === riyadhToday && !rec3.streakResetAt && /يستخدم تغييرك المجاني/.test(daysWords), JSON.stringify([rec3?.daysPerWeek, rec3?.lastSettingsChangeAt, rec3?.streakResetAt]))
  // A whole new plan, now inside thirty days of that change: the sheet says it ends the streak, and he may still refuse.
  const planOld = JSON.stringify(await planStored())
  const newPlanArgs = { note: 'أربعة أيام', plan: { name: 'علوي سفلي', days: [
    { name: 'Upper', exercises: [{ name: 'Bench Press', sets: 4, reps_min: 6, reps_max: 8, rest_seconds: 150 }, { name: 'Lat Pulldown' }] },
    { name: 'Lower', exercises: [{ name: 'Leg Press', sets: 4 }] },
  ] } }
  await tool(tok.access_token, 'propose_new_plan', newPlanArgs)
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  const planWords = await page.locator('.k-sheet').last().innerText().catch(() => '')
  ok('new plan: the sheet shows its days and exercises, and that switching now ends the streak', /خطة جديدة: علوي سفلي/.test(planWords) && /Upper/.test(planWords) && /4×6–8/.test(planWords) && /يكسر الستريك/.test(planWords) && /التغيير المجاني بعد/.test(planWords), planWords)
  const costAt = await page.getByTestId('ar-cost').boundingBox().catch(() => null)
  const footAt = await page.getByTestId('ar-actions').boundingBox().catch(() => null)
  ok('new plan: the cost is where he reads it without scrolling — above the buttons, before the details', !!costAt && !!footAt && costAt.y + costAt.height <= footAt.y + 1
    && /يكسر الستريك/.test(await page.getByTestId('ar-cost').innerText()), JSON.stringify([costAt, footAt]))
  await page.screenshot({ path: `${OUT}/10-new-plan-request.png` })
  await page.getByTestId('ar-reject').click(); await settle(page, 1200)
  ok('new plan: refused, his plan is the one he had', JSON.stringify(await planStored()) === planOld && (await mine()).requests[0].status === 'rejected')
  await tool(tok.access_token, 'propose_new_plan', newPlanArgs)
  await nudge()
  await sheet.waitFor({ timeout: 8000 }).catch(() => {})
  await page.getByTestId('ar-approve').click(); await settle(page, 1500)
  const planNew = await planStored()
  const rec4 = await stored(page, 'hf_recovery')
  ok('new plan: approved, it is his plan from its first day — as the builder puts a new plan in, the old one kept',
    planNew.planName === 'علوي سفلي' && planNew.weeklySchedule.map(d => d.name).join() === 'Upper,Lower' && planNew.weeklySchedule[0].exercises[0].sets === 4 && planNew.weeklySchedule[0].exercises[0].repsMin === 6
    && planNew.weeklySchedule[0].exercises[0].muscle === 'Chest' && planNew.startDate === riyadhToday && (await stored(page, 'hf_plan_index')) === 0
    && JSON.stringify((await stored(page, 'hf_plan_prev'))?.plan) === planOld && rec4.streakResetAt === riyadhToday, JSON.stringify([planNew.planName, planNew.weeklySchedule.map(d => d.name), rec4.streakResetAt]))
  ok('through all of it his saved sessions are the ones he saved', (await stored(page, 'hf_sessions')).length === 2 && JSON.stringify((await stored(page, 'hf_sessions'))[0].exercises) === JSON.stringify(sessions[0].exercises))
  ok('app: no page errors after the requests', errors.length === 0, errors.join('; '))

  // ── «إلغاء الربط» stops it ──
  await page.reload({ waitUntil: 'domcontentloaded' }); await settle(page, 1500)
  for (const name of ['تم', 'كمّل', 'تمام']) {
    const b = page.getByRole('button', { name, exact: true })
    if (await b.count()) { await b.first().click().catch(() => {}); await settle(page, 600) }
  }
  await openSettings(page)
  await page.getByText('الخصوصية', { exact: true }).click(); await settle(page)
  ok('app: الخصوصية now says «مربوط»', /مربوط/.test(await page.locator('.st').innerText()) && !/مو مربوط/.test(await page.locator('.st').innerText()))
  await page.getByText('ربط المساعد', { exact: true }).first().click(); await settle(page, 1500)
  const linkedText = await page.locator('.st').innerText()
  ok('app: shows one session on the server and that the assistant read it', /حصص على السيرفر\s*1/.test(linkedText) && !/ما قرأ للحين/.test(linkedText), linkedText)
  await page.screenshot({ path: `${OUT}/6-linked-status.png`, fullPage: true })
  await page.getByText('إلغاء الربط', { exact: true }).click(); await settle(page, 500)
  ok('unlink: a sheet asks «تلغي الربط؟» first', /تلغي الربط؟/.test(await page.locator('.k-sheet').last().innerText()))
  ok('unlink: still readable until he confirms', (await tool(tok.access_token, 'get_latest_workout')).status === 200)
  await page.locator('.k-sheet').last().getByRole('button', { name: 'ألغِ الربط' }).click()
  await page.getByTestId('al-start').waitFor({ timeout: 6000 }).catch(() => {})
  await settle(page, 800)
  const afterRead = await tool(tok.access_token, 'get_latest_workout')
  ok('unlink: the assistant is turned away at once (401)', afterRead.status === 401, String(afterRead.status))
  const renew = await (await fetch(asm.token_endpoint, { method: 'POST', headers: H, body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: reg.client_id }) })).json()
  ok('unlink: and cannot renew its access', renew.error === 'invalid_grant', JSON.stringify(renew))
  const left = Number((await dev.store.db.query('select (select count(*) from meran_link.sessions) + (select count(*) from meran_link.tokens) + (select count(*) from meran_link.links) as n')).rows[0].n)
  ok('unlink: the server\'s copy is gone', left === 0, String(left))
  ok('unlink: the phone holds no link and nothing waiting', (await stored(page, 'meran_assistant_link')) === null && (await stored(page, 'meran_assistant_revokes')) === null)
  ok('unlink: his log on the phone is untouched', (await stored(page, 'hf_sessions')).length === 2)
  // After it: a new workout goes nowhere.
  const callsAfter = calls.length
  await saveWorkout(page)
  await settle(page, 3500)
  ok('unlink: a workout saved afterwards is sent nowhere', !calls.slice(callsAfter).some(c => /link\/(sync|start|pair|requests)/.test(c.path)), JSON.stringify(calls.slice(callsAfter)))
  ok('app: no page errors', errors.length === 0, errors.join('; '))
  await desk.close()
  await ctx.close()
}

await browser.close()
await dev.close()

const failed = results.filter(r => !r[1])
for (const [name, pass, extra] of results) console.log(`${pass ? '✓' : '✗'} ${name}${!pass && extra ? ` — ${extra}` : ''}`)
console.log(`\n${results.length - failed.length}/${results.length} passed (mode: ${MODE})`)
process.exit(failed.length ? 1 : 0)

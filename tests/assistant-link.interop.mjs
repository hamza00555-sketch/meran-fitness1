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
  get clientMetadata() { return { client_name: 'MCP SDK client (interop check)', redirect_uris: [CALLBACK], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'workouts.read' } },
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
const ans = await post('authorize', { ...q, decision: 'allow', pair_code: pair.code })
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
  ok('tools/list: the two read-only tools, schemas accepted by the library', tools.tools.map(t => t.name).join() === 'get_latest_workout,list_workouts_since' && tools.tools.every(t => t.annotations?.readOnlyHint === true))
  const latest = await client.callTool({ name: 'get_latest_workout', arguments: {} })
  ok('get_latest_workout: the session, and it passes the tool\'s own output schema', latest.structuredContent?.workouts?.[0]?.date === '2026-12-21' && latest.structuredContent.workouts[0].exercises[0].sets[0].unit === 'kg', JSON.stringify(latest.structuredContent))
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

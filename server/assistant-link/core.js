// ── «ربط المساعد»: the server, as plain functions ─────────────
//
// Everything the link needs over HTTP, with no framework and no I/O of
// its own: a request comes in as a plain object, an answer goes out as
// one. api/assistant.js adapts it to Vercel; the tests and the local
// dev server (scripts/assistant-link-dev.mjs) call it directly.
//
//   the phone (same origin, holds the link's device key)
//     POST link/start    begin a link (the first phone to do so owns the server)
//     POST link/pair     a one-time pairing code to type on the consent page
//     POST link/sync     the saved sessions, the plan and a started session, one way: phone → here
//     POST link/status   what is stored, who is linked, last read
//     POST link/revoke   end it: the copy and every grant go
//     POST link/requests          what an assistant asked to change, waiting for him
//     POST link/requests/settle   he approved it and it was applied, he refused it, or it could not be applied
//
//   the assistant (OAuth 2.1, public client, PKCE S256)
//     GET  /.well-known/oauth-protected-resource      (prm)
//     GET  /.well-known/oauth-authorization-server    (asm)
//     POST register      dynamic client registration
//     GET  authorize     the consent page; POST: the answer
//     POST token         code → tokens; refresh
//     POST /mcp          the tools (mcp.js): reading, and filing requests for a change
//
// The database is the authority (schema.sql): every `rpc` below hands the
// caller's own secret to a function that checks it. This file holds no
// secret and decides no access — it speaks the protocols.
//
// What an assistant can do here, in full: read the linked phone's saved
// sessions and its plan in the shared shape (shape.js). There is no write
// path for it — and, when he allowed it at sign-in, file a request for a
// change, which changes nothing until the phone settles it on his approval.

import { randomBytes, randomInt } from 'node:crypto'
import { cleanWorkout, cleanPlan, cleanActive, cleanOutcome } from './shape.js'
import { handleMcp, SCOPE } from './mcp.js'
import { PROPOSE_SCOPE, scopeHas } from './requests.js'
import { consentPage, errorPage } from './authorize-page.js'

export const ACCESS_TTL = 3600                 // an hour
export const REFRESH_TTL = 90 * 24 * 3600      // ninety days, renewed at each refresh
export const PAIR_TTL = 600                    // ten minutes to type the code
export const CODE_TTL = 120
export const PLAN_MAX_BYTES = 150000           // today and two weeks of days are a tenth of this
// What a link may be granted: reading (always), and — only when the
// assistant asks for it and he leaves it allowed on the consent page —
// filing requests for changes he then approves in the app.
export const SCOPES = [SCOPE, PROPOSE_SCOPE]

// Where an authorization code may be sent: ChatGPT's own callbacks, and
// nothing else unless the deployment adds to it (tests do).
export const CHATGPT_REDIRECTS = [
  'https://chatgpt.com/connector_platform_oauth_redirect',
  'https://chatgpt.com/connector/oauth/*',
]
// A browser on another site has no business calling /mcp. A server-side
// caller sends no Origin at all.
const MCP_ORIGINS = ['https://chatgpt.com', 'https://chat.openai.com']

const token = (bytes = 32) => randomBytes(bytes).toString('base64url')
const pairCode = () => String(randomInt(0, 1e9)).padStart(9, '0')
const json = (status, body, headers = {}) => ({
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  body: JSON.stringify(body),
})
const html = (status, body, nonce) => ({
  status,
  headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`,
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  },
  body,
})
const str = (v, max = 2000) => (typeof v === 'string' && v.length <= max ? v : '')

export function redirectAllowed(uri, patterns) {
  if (typeof uri !== 'string' || uri.length > 500 || uri.includes('#')) return false
  let u
  try { u = new URL(uri) } catch { return false }
  if (u.username || u.password) return false
  return patterns.some(p => (p.endsWith('*') ? uri.startsWith(p.slice(0, -1)) && uri.length > p.length - 1 : uri === p))
}

function withParams(uri, params) {
  const u = new URL(uri)
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') u.searchParams.set(k, v)
  return u.toString()
}

/**
 * @param {object} cfg
 * @param {string} cfg.origin  the canonical public origin, e.g. https://meran-fitness1.vercel.app
 * @param {(name: string, payload: object) => Promise<object>} cfg.rpc  calls a schema.sql function
 * @param {string[]} [cfg.extraRedirects]  more allowed redirect URIs (exact, or a prefix ending in *)
 * @param {() => number} [cfg.now]  the clock «today» is read from (tests set it)
 */
export function createLinkServer({ origin, rpc, extraRedirects = [], now = () => Date.now() }) {
  const base = String(origin || '').replace(/\/+$/, '')
  const api = `${base}/api/assistant`
  const mcpUrl = `${base}/mcp`
  const redirects = [...CHATGPT_REDIRECTS, ...extraRedirects]
  const resources = new Set([base, `${base}/`, mcpUrl, `${mcpUrl}/`])
  // The one protected resource on this origin is /mcp, and its metadata
  // names exactly the address a client was given — a client that compares
  // the two strictly (RFC 9728) must find them identical.
  const prmUrl = `${base}/.well-known/oauth-protected-resource/mcp`

  const prm = () => ({
    resource: mcpUrl,
    authorization_servers: [base],
    scopes_supported: SCOPES,
    bearer_methods_supported: ['header'],
    resource_name: 'Meran — workout log',
  })
  const asm = {
    issuer: base,
    authorization_endpoint: `${api}/authorize`,
    token_endpoint: `${api}/token`,
    registration_endpoint: `${api}/register`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: SCOPES,
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: false,
  }

  const challenge = (error) => ({
    'WWW-Authenticate': `Bearer resource_metadata="${prmUrl}", scope="${SCOPES.join(' ')}"${error ? `, error="${error}"` : ''}`,
  })

  // ── the phone ──
  async function link(route, body) {
    const id = str(body?.link_id, 64), key = str(body?.device_key, 200)
    if (!id || !key) return json(400, { error: 'bad_request' })
    const fail = (r) => json(r.error === 'denied' || r.error === 'not_owner' ? 403 : r.error === 'gone' ? 404 : r.error === 'busy' ? 429 : r.error === 'full' ? 413 : r.error === 'exists' ? 409 : 400, { error: r.error })
    if (route === 'link/start') {
      const since = body.since == null ? null : str(body.since, 10)
      if (since !== null && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return json(400, { error: 'bad_request' })
      const r = await rpc('ml_link_start', { link_id: id, device_key: key, owner_key: str(body.owner_key, 200), since })
      return r.ok ? json(200, { ok: true, mcp_url: mcpUrl }) : fail(r)
    }
    if (route === 'link/pair') {
      for (let i = 0; i < 4; i++) {
        const code = pairCode()
        const r = await rpc('ml_pair_code', { link_id: id, device_key: key, code, ttl: PAIR_TTL })
        if (r.ok) return json(200, { ok: true, code, expires_at: r.expires_at })
        if (r.error !== 'retry') return fail(r)
      }
      return json(503, { error: 'retry' })
    }
    if (route === 'link/sync') {
      const upsert = []
      for (const item of Array.isArray(body.upsert) ? body.upsert.slice(0, 200) : []) {
        const data = cleanWorkout(item?.data)          // only the shared shape is ever stored
        const sid = str(String(item?.id ?? ''), 64)
        if (!data || !sid) continue
        const seq = Number.isSafeInteger(item.seq) && item.seq >= 0 ? item.seq : 0
        upsert.push({ id: sid, day: data.date, seq, data })
      }
      const remove = (Array.isArray(body.remove) ? body.remove.slice(0, 500) : []).map(x => str(String(x ?? ''), 64)).filter(Boolean)
      // The plan rides along when the phone sends one (an older app sends
      // none, and the stored one stays): only the shared shape is stored,
      // and one too large to be a plan is left out rather than failing
      // the sessions it came with. `plan: true` is the store saying it
      // kept it — a store that does not know plans yet says nothing, and
      // the phone offers it again.
      const cleaned = body.plan == null ? null : cleanPlan(body.plan)
      const plan = cleaned && JSON.stringify(cleaned).length <= PLAN_MAX_BYTES ? cleaned : null
      // «بدأ التمرين»: a session that started, or ended — the same way: the
      // shared shape only, and `active: true` only when the store kept it.
      const active = body.active == null ? null : cleanActive(body.active)
      const r = await rpc('ml_sync', { link_id: id, device_key: key, upsert, remove, ...(plan ? { plan } : null), ...(active ? { active } : null) })
      return r.ok
        ? json(200, { ok: true, count: r.count, ...(plan && r.plan === true ? { plan: true } : null), ...(active && r.active === true ? { active: true } : null) })
        : fail(r)
    }
    if (route === 'link/status') {
      const r = await rpc('ml_status', { link_id: id, device_key: key })
      return r.ok ? json(200, { ...r, mcp_url: mcpUrl }) : fail(r)
    }
    if (route === 'link/revoke') {
      const r = await rpc('ml_revoke', { link_id: id, device_key: key })
      return r.ok ? json(200, { ok: true }) : fail(r)
    }
    // What an assistant asked to change. Only this phone — the link's
    // device key — sees the requests whole and says how each ended.
    if (route === 'link/requests') {
      const r = await rpc('ml_requests_pull', { link_id: id, device_key: key })
      return r.ok ? json(200, { ok: true, enabled: r.enabled === true, pending: r.pending || [], recent: r.recent || [] }) : fail(r)
    }
    if (route === 'link/requests/settle') {
      const status = str(body.status, 20)
      if (!['applied', 'rejected', 'failed'].includes(status)) return json(400, { error: 'bad_request' })
      const result = cleanOutcome(body.result)
      const r = await rpc('ml_request_settle', { link_id: id, device_key: key, id: str(String(body.id ?? ''), 64), status, ...(result ? { result } : null) })
      return r.ok ? json(200, { ok: true }) : fail(r)
    }
    return json(404, { error: 'not_found' })
  }

  // ── the assistant: registration ──
  async function register(body) {
    const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : []
    if (!uris.length || uris.length > 5 || !uris.every(u => redirectAllowed(u, redirects))) {
      return json(400, { error: 'invalid_redirect_uri', error_description: 'Only ChatGPT\'s OAuth callback URLs are accepted.' })
    }
    // Every client here is a public one: no client secret exists, PKCE is
    // what proves the token request. Whatever method a client asks for,
    // it is registered — and told it is registered — as "none" (RFC 7591
    // lets the server substitute), so a client that asks for a secret out
    // of habit can still connect.
    const client_id = token(18)
    const client_name = str(body.client_name, 80) || 'Assistant'
    const r = await rpc('ml_client_register', { client_id, name: client_name, redirect_uris: uris })
    if (!r.ok) return json(r.error === 'busy' ? 429 : 400, { error: r.error === 'busy' ? 'temporarily_unavailable' : 'invalid_client_metadata' })
    return json(201, {
      client_id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name,
      redirect_uris: uris,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: SCOPES.join(' '),
    })
  }

  // The OAuth request, checked. `trusted` false: the client or the
  // redirect cannot be vouched for, so nobody is sent back there.
  async function checkAuthRequest(q) {
    const client_id = str(q.client_id, 200), redirect_uri = str(q.redirect_uri, 500)
    const c = client_id ? await rpc('ml_client_get', { client_id }) : { ok: false }
    if (!c.ok || !Array.isArray(c.redirect_uris) || !c.redirect_uris.includes(redirect_uri) || !redirectAllowed(redirect_uri, redirects)) {
      return { trusted: false }
    }
    const params = {
      client_id, redirect_uri,
      state: str(q.state, 1000),
      code_challenge: str(q.code_challenge, 128),
      code_challenge_method: str(q.code_challenge_method, 10),
      scope: str(q.scope, 200),
      resource: str(q.resource, 500),
      response_type: str(q.response_type, 20),
    }
    let error = null
    if (params.response_type !== 'code') error = 'unsupported_response_type'
    else if (params.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(params.code_challenge)) error = 'invalid_request'
    else if (params.resource && !resources.has(params.resource)) error = 'invalid_target'
    else if (params.scope && !params.scope.split(/\s+/).filter(Boolean).every(s => SCOPES.includes(s))) error = 'invalid_scope'
    return { trusted: true, params, error, clientName: c.name }
  }
  const backWith = (params, extra) => withParams(params.redirect_uri, { ...extra, state: params.state, iss: base })

  async function authorizeGet(q) {
    const nonce = token(12)
    const a = await checkAuthRequest(q)
    if (!a.trusted) return html(400, errorPage({ nonce, message: 'طلب الربط هذا مو من مساعد معروف عندنا.' }), nonce)
    if (a.error) return { status: 302, headers: { Location: backWith(a.params, { error: a.error }), 'Cache-Control': 'no-store' }, body: '' }
    return html(200, consentPage({ nonce, clientName: a.clientName, params: a.params, action: `${api}/authorize`, wantsPropose: scopeHas(a.params.scope, PROPOSE_SCOPE) }), nonce)
  }

  async function authorizePost(body) {
    const a = await checkAuthRequest(body || {})
    if (!a.trusted) return json(400, { error: 'invalid_client' })
    if (a.error) return json(200, { redirect: backWith(a.params, { error: a.error }) })
    if (body.decision !== 'allow') return json(200, { redirect: backWith(a.params, { error: 'access_denied' }) })
    const pair = String(body.pair_code ?? '').replace(/\D/g, '')
    if (pair.length !== 9) return json(400, { error: 'bad_code' })
    const code = token(32)
    // Reading is what a link is. Asking for changes is granted only when
    // the assistant asked for it AND he left it allowed on this page.
    const scope = scopeHas(a.params.scope, PROPOSE_SCOPE) && body.allow_propose === true ? SCOPES.join(' ') : SCOPE
    const r = await rpc('ml_authorize', {
      pair_code: pair, client_id: a.params.client_id, redirect_uri: a.params.redirect_uri,
      challenge: a.params.code_challenge, resource: a.params.resource || mcpUrl, scope, code, ttl: CODE_TTL,
    })
    if (!r.ok) return json(r.error === 'throttled' ? 429 : 400, { error: r.error === 'throttled' ? 'throttled' : r.error === 'bad_code' ? 'bad_code' : 'invalid_request' })
    return json(200, { redirect: backWith(a.params, { code }) })
  }

  async function tokenEndpoint(body) {
    const grant = str(body?.grant_type, 40)
    const oauthError = (error, status = 400) => json(status, { error }, { Pragma: 'no-cache' })
    if (grant === 'authorization_code') {
      const access_token = token(32), refresh_token = token(32)
      const r = await rpc('ml_token', {
        code: str(body.code, 200), client_id: str(body.client_id, 200), redirect_uri: str(body.redirect_uri, 500),
        verifier: str(body.code_verifier, 200), access_token, refresh_token, access_ttl: ACCESS_TTL, refresh_ttl: REFRESH_TTL,
      })
      if (!r.ok) return oauthError('invalid_grant')
      return json(200, { access_token, token_type: 'Bearer', expires_in: r.expires_in, refresh_token, scope: r.scope || SCOPE }, { Pragma: 'no-cache' })
    }
    if (grant === 'refresh_token') {
      const access_token = token(32), new_refresh_token = token(32)
      const r = await rpc('ml_refresh', {
        refresh_token: str(body.refresh_token, 200), client_id: str(body.client_id, 200),
        access_token, new_refresh_token, access_ttl: ACCESS_TTL, refresh_ttl: REFRESH_TTL,
      })
      if (!r.ok) return oauthError('invalid_grant')
      return json(200, { access_token, token_type: 'Bearer', expires_in: r.expires_in, refresh_token: new_refresh_token, scope: r.scope || SCOPE }, { Pragma: 'no-cache' })
    }
    return oauthError('unsupported_grant_type')
  }

  // ── the assistant: the tools ──
  async function mcp(req) {
    if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' })
    const o = req.headers.origin
    if (o && o !== base && !MCP_ORIGINS.includes(o)) return json(403, { error: 'forbidden_origin' })
    const auth = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')
    if (!auth) return json(401, { error: 'unauthorized' }, challenge())
    const access_token = auth[1].trim()
    const read = (q) => rpc('ml_read', { access_token, ...q })
    const ok = await read({ mode: 'check' })
    if (!ok.ok) return json(401, { error: 'invalid_token' }, challenge('invalid_token'))
    if (req.body === undefined) return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
    // Requests for a change: filed, read back and taken back with the same token. Nothing here settles one.
    const requests = {
      file: (data, ttl) => rpc('ml_request_new', { access_token, id: token(12), data, ttl }),
      list: (limit) => rpc('ml_request_list', { access_token, limit }),
      withdraw: (id) => rpc('ml_request_withdraw', { access_token, id }),
    }
    const out = await handleMcp({ message: req.body, headers: req.headers, read, requests, scope: ok.scope || SCOPE, now: now() })
    if (out.auth) return json(401, { error: 'invalid_token' }, challenge('invalid_token'))
    if (!out.body) return { status: out.status, headers: { 'Cache-Control': 'no-store' }, body: '' }
    return json(out.status, out.body)
  }

  /**
   * One request.
   * @param {{ method: string, route: string, query?: object, headers?: object, body?: any }} req
   *   `route` is the path under /api/assistant ('mcp', 'prm', 'asm', 'token', 'link/sync', …);
   *   `headers` lower-cased; `body` already parsed (JSON or form), undefined if it could not be.
   */
  async function handle(req) {
    const { method, route } = req
    const query = req.query || {}
    req.headers = req.headers || {}
    try {
      if (route === 'mcp') return await mcp(req)
      if (route === 'prm' || route === 'prm/mcp') {
        return method === 'GET' ? json(200, prm(), { 'Cache-Control': 'public, max-age=300' }) : json(405, { error: 'method_not_allowed' })
      }
      if (route === 'asm') return method === 'GET' ? json(200, asm, { 'Cache-Control': 'public, max-age=300' }) : json(405, { error: 'method_not_allowed' })
      if (route === 'health') return json(200, { ok: true })
      if (route === 'keepalive') return json(200, await rpc('ml_keepalive', {}))
      if (route === 'authorize' && method === 'GET') return await authorizeGet(query)
      if (method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' })
      if (req.body === undefined || req.body === null || typeof req.body !== 'object') return json(400, { error: 'bad_request' })
      if (route === 'authorize') return await authorizePost(req.body)
      if (route === 'register') return await register(req.body)
      if (route === 'token') return await tokenEndpoint(req.body)
      if (route.startsWith('link/')) return await link(route, req.body)
      return json(404, { error: 'not_found' })
    } catch (e) {
      // The store could not be reached, or it refused in a way the code
      // above did not expect. Nothing is half-said: a plain 503.
      return json(503, { error: 'unavailable' })
    }
  }

  return { handle, mcpUrl, metadata: { prm: prm(), asm } }
}

/** For a deployment that has no store configured yet: every route says so. */
export function unconfigured() {
  return { handle: async () => json(503, { error: 'not_configured' }) }
}

/** Where a request path lands, when no rewrite named the route. */
export function routeOf(pathname) {
  const p = pathname.replace(/\/+$/, '')
  if (p === '/mcp') return 'mcp'
  if (p === '/.well-known/oauth-protected-resource') return 'prm'
  if (p === '/.well-known/oauth-protected-resource/mcp') return 'prm/mcp'
  if (p === '/.well-known/oauth-authorization-server') return 'asm'
  const m = /^\/api\/assistant\/(.+)$/.exec(p)
  return m ? m[1] : ''
}

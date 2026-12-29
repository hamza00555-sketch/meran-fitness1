// The rig the specs for «ربط المساعد» stand on: the real schema.sql in an
// in-process Postgres, the real server in front of it, a phone that holds
// a link's key, and an assistant that signs in the way ChatGPT does.
// Nothing leaves the machine.

import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'

const { createLinkServer } = await import('../server/assistant-link/core.js')
const { SCOPE } = await import('../server/assistant-link/mcp.js')
const { localStore } = await import('../scripts/assistant-link-pglite.mjs')

export const ORIGIN = 'https://meran.example'
export const CALLBACK = 'https://chatgpt.com/connector_platform_oauth_redirect'

export const b64u = (buf) => Buffer.from(buf).toString('base64url')
export const pkce = () => {
  const verifier = b64u(randomBytes(32))
  return { verifier, challenge: b64u(createHash('sha256').update(verifier).digest()) }
}

/**
 * @param {object} [o]
 * @param {string} [o.schema]  the SQL the store starts from (default: schema.sql as it is)
 * @param {{ t: number }} [o.clock]  the moment the server reads «today» at (default: now)
 */
export async function rig({ extraRedirects = [], schema, clock } = {}) {
  const store = await localStore({ schema })
  const server = createLinkServer({ origin: ORIGIN, rpc: store.rpc, extraRedirects, ...(clock ? { now: () => clock.t } : null) })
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
  // `scope`: what the assistant asks for; `allowPropose`: whether he leaves «يقترح تغييرات» ticked on Meran's page.
  async function connect(pairCode, { name = 'ChatGPT', scope = SCOPE, allowPropose = false } = {}) {
    const reg = await call('POST', 'register', { body: { client_name: name, redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none' } })
    assert.equal(reg.status, 201)
    const { verifier, challenge } = pkce()
    const params = {
      response_type: 'code', client_id: reg.json.client_id, redirect_uri: CALLBACK, state: 'st-1',
      code_challenge: challenge, code_challenge_method: 'S256', scope, resource: `${ORIGIN}/mcp`,
    }
    const page = await call('GET', 'authorize', { query: params })
    assert.equal(page.status, 200)
    const ans = await call('POST', 'authorize', { body: { ...params, decision: 'allow', pair_code: pairCode, allow_propose: allowPropose } })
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

export const item = (id, day, sets = [{ weight: 60, reps: 8 }], name = 'Bench Press') => ({
  id: String(id), seq: id, day, data: { date: day, exercises: [{ name, sets }] },
})

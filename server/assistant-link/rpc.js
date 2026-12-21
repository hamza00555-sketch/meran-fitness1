// ── Calling schema.sql's functions over Supabase's REST API ────
//
// Each function takes one jsonb named `p` and returns one jsonb. The key
// is the project's publishable key — public by design; the functions
// check the caller's own secret themselves (see schema.sql).

export function postgrestRpc({ url, key, fetchImpl = globalThis.fetch, timeoutMs = 8000 }) {
  const base = String(url).replace(/\/+$/, '')
  const headers = { apikey: key, 'Content-Type': 'application/json' }
  // The older JWT-style anon key is also the bearer; the newer
  // `sb_publishable_…` key goes in `apikey` alone.
  if (/^eyJ/.test(key)) headers.Authorization = `Bearer ${key}`
  return async function rpc(name, payload) {
    const res = await fetchImpl(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST', headers, body: JSON.stringify({ p: payload }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) throw new Error(`rpc ${name}: HTTP ${res.status}`)
    return res.json()
  }
}

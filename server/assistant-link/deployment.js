// ── Where the live link runs ───────────────────────────────────
// Hamza switched the link on on 21 Dec 2026: «ارفعه بس اذا ماضبط بقولك
// شيله». What is written here is not secret: the origin is the app's own
// address, and the store's URL and publishable key are public by design —
// schema.sql checks every caller's own secret itself.
//
// The link is live on the production deployment only. Previews and local
// builds stay off unless told otherwise: the MERAN_LINK_* variables and
// VITE_ASSISTANT_LINK still work, and win.
//
// To take it away («شيله»): set `enabled` to false and deploy — the app
// loses its «الخصوصية» row and the server answers 503 again. CLAUDE.md
// has the rest (his copy on the store, the release note, the store).

export const DEPLOYMENT = {
  enabled: true,
  origin: 'https://meran-fitness1.vercel.app',
  storeUrl: 'https://ldzlnolctcpdtkxfecze.supabase.co',
  storeKey: 'sb_publishable_Tar6P9soeWsb8llw2wygyQ_8Lhy1Rz2',
}

const live = (env) => DEPLOYMENT.enabled === true && env.VERCEL_ENV === 'production'

/** What the server runs with here, or null: the link is off. */
export function serverConfig(env = process.env) {
  const { MERAN_LINK_ORIGIN: origin, MERAN_LINK_SUPABASE_URL: storeUrl, MERAN_LINK_SUPABASE_KEY: storeKey } = env
  if (origin && storeUrl && storeKey) return { origin, storeUrl, storeKey }
  if (live(env)) return { origin: DEPLOYMENT.origin, storeUrl: DEPLOYMENT.storeUrl, storeKey: DEPLOYMENT.storeKey }
  return null
}

/** Whether a build made here carries the link (vite.config.js). */
export function appHasLink(env = process.env) {
  if (env.VITE_ASSISTANT_LINK === '1') return true
  if (env.VITE_ASSISTANT_LINK === '0') return false
  return live(env)
}

// ── «ربط المساعد» on Vercel ───────────────────────────────────
// One function behind every link route (vercel.json sends them here with
// ?r=<route>): the phone's link/*, the assistant's OAuth endpoints and
// /mcp. The logic is server/assistant-link/core.js.
//
// It runs only when the deployment is told where things are:
//   MERAN_LINK_ORIGIN         the app's public origin (the OAuth issuer)
//   MERAN_LINK_SUPABASE_URL   the private store's API URL
//   MERAN_LINK_SUPABASE_KEY   its publishable key (not a secret)
// Without them every route answers 503 not_configured — the link is off.

import { createLinkServer, unconfigured } from '../server/assistant-link/core.js'
import { postgrestRpc } from '../server/assistant-link/rpc.js'
import { nodeHandler } from '../server/assistant-link/node.js'

const { MERAN_LINK_ORIGIN, MERAN_LINK_SUPABASE_URL, MERAN_LINK_SUPABASE_KEY } = process.env

const server = MERAN_LINK_ORIGIN && MERAN_LINK_SUPABASE_URL && MERAN_LINK_SUPABASE_KEY
  ? createLinkServer({
      origin: MERAN_LINK_ORIGIN,
      rpc: postgrestRpc({ url: MERAN_LINK_SUPABASE_URL, key: MERAN_LINK_SUPABASE_KEY }),
    })
  : unconfigured()

export default nodeHandler(server)

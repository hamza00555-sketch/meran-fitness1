// ── «ربط المساعد» on Vercel ───────────────────────────────────
// One function behind every link route (vercel.json sends them here with
// ?r=<route>): the phone's link/*, the assistant's OAuth endpoints and
// /mcp. The logic is server/assistant-link/core.js.
//
// It runs only where the deployment knows where things are — the
// production deployment (server/assistant-link/deployment.js), or
// wherever these are set:
//   MERAN_LINK_ORIGIN         the app's public origin (the OAuth issuer)
//   MERAN_LINK_SUPABASE_URL   the private store's API URL
//   MERAN_LINK_SUPABASE_KEY   its publishable key (not a secret)
// Anywhere else every route answers 503 not_configured — the link is off.

import { createLinkServer, unconfigured } from '../server/assistant-link/core.js'
import { postgrestRpc } from '../server/assistant-link/rpc.js'
import { nodeHandler } from '../server/assistant-link/node.js'
import { serverConfig } from '../server/assistant-link/deployment.js'

const cfg = serverConfig()

const server = cfg
  ? createLinkServer({ origin: cfg.origin, rpc: postgrestRpc({ url: cfg.storeUrl, key: cfg.storeKey }) })
  : unconfigured()

export default nodeHandler(server)

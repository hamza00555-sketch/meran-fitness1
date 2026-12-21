// ── «ربط المساعد»: is it switched on in this build? ───────────
// On in the production build since Hamza approved it (21 Dec 2026), and
// in a build asked for it with VITE_ASSISTANT_LINK=1; off everywhere
// else (server/assistant-link/deployment.js decides, vite.config.js
// writes the answer here). A build without it carries no trace of the
// link — no «الخصوصية» row, no sync, no request, not even its code: the
// bundler sees a plain `false` and drops everything behind it.
// Outside a build (the unit tests) the global is not there: off.
export const ASSISTANT_LINK_ENABLED = globalThis.__ASSISTANT_LINK__ === true

export const LINK_API = '/api/assistant'

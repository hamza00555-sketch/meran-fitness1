// ── «ربط المساعد»: is it switched on in this build? ───────────
// Off unless the build is told otherwise (VITE_ASSISTANT_LINK=1, read in
// vite.config.js): the link needs a private store on the server, and
// until Hamza approves one the app carries no trace of it — no
// «الخصوصية» row, no sync, no request, not even its code (the bundler
// sees a plain `false` here and drops everything behind it).
// Outside a build (the unit tests) the global is not there: off.
export const ASSISTANT_LINK_ENABLED = globalThis.__ASSISTANT_LINK__ === true

export const LINK_API = '/api/assistant'

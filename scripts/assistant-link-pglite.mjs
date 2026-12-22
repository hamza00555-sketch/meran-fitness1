// ── schema.sql in an in-process Postgres, for tests and local runs ──
// The same SQL the real store runs, behind the same `rpc(name, payload)`
// the server uses — so the tests exercise the functions that decide
// access, not a stand-in for them. Nothing here leaves the machine.

import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

export const SCHEMA_URL = new URL('../server/assistant-link/schema.sql', import.meta.url)

/** @param {{ schema?: string }} [o]  the SQL to start from (default: schema.sql as it is) */
export async function localStore({ schema } = {}) {
  const db = new PGlite()
  await db.exec(schema ?? await readFile(SCHEMA_URL, 'utf8'))
  const rpc = async (name, payload) => {
    if (!/^ml_[a-z_]+$/.test(name)) throw new Error(`not a link function: ${name}`)
    const r = await db.query(`select public.${name}($1::jsonb) as r`, [JSON.stringify(payload ?? {})])
    return r.rows[0].r
  }
  return { db, rpc, close: () => db.close() }
}

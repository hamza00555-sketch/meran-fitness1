// ── What an assistant can ask Meran ───────────────────────────
//
// A Model Context Protocol server with four read-only tools:
//   get_latest_workout            the newest saved session
//   list_workouts_since(since)    sessions on or after a day, oldest first
//   get_today_plan                today in Riyadh: workout or rest, which
//                                 workout, whether it is done, what it holds
//   get_upcoming_schedule(days)   the days after today, the same way
// There is no tool that writes; there is nothing here to write with.
//
// The first two are as they were when he linked (21 Dec 2026): same
// names, same arguments, every key they answered with. The plan tools and
// four more keys on a workout came on 22 Dec — under the same address,
// the same sign-in and the same scope, so a link made before them reads
// them without being made again. What the app has no record of is
// answered null, never made up (shape.js NOT_RECORDED, plan.js).
//
// 23 Dec: ChatGPT kept the list of tools it took when he linked — the
// first two — and a refresh and a new sign-in did not bring the plan's
// two. So get_latest_workout, which that list has, also carries
// `today_plan` and `upcoming_schedule` (seven days): the very answers of
// get_today_plan and get_upcoming_schedule, from the same functions, so a
// client that never learns of the new tools reads the plan all the same.
//
// Stateless: every POST is answered on its own with a JSON body. It
// speaks both eras of the protocol on the one endpoint —
//   · up to 2025-11-25: `initialize`, then `tools/list` / `tools/call`
//   · 2026-07-28: no handshake; the version rides on every request
//     (`MCP-Protocol-Version` and `_meta`), `server/discover` describes
//     the server, and every result says `resultType`.
// Authentication is the caller's (core.js): nothing reaches this file
// without a valid access token, whose link `read` is already bound to.

import { answerWorkout } from './shape.js'
import { todayPlan, upcomingSchedule, UPCOMING_DEFAULT, UPCOMING_MAX, TIMEZONE, DAY_STARTS_AT } from './plan.js'

export const SERVER_INFO = { name: 'meran-workouts', title: 'مران — سجل التمارين', version: '1.2.0' }
export const MODERN = '2026-07-28'
export const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26']
export const SUPPORTED = [MODERN, ...LEGACY]
export const SCOPE = 'workouts.read'

const META_VERSION = 'io.modelcontextprotocol/protocolVersion'
const META_SERVER = 'io.modelcontextprotocol/serverInfo'

const INSTRUCTIONS = 'Meran (مران) is the user\'s own gym app. These tools read two things from it. '
  + '(1) The workout sessions the user saved: the date, and for each exercise its sets with weight (kg) and reps — '
  + 'get_latest_workout for the most recent session, list_workouts_since for everything from a given day on. '
  + '(2) The plan as the app works it out: get_today_plan says whether today is a workout or a rest day, which workout, '
  + 'whether it is done, and its planned exercises with sets and target reps; get_upcoming_schedule gives the days after today the same way. '
  + `«Today» is Meran\'s day in Riyadh (${TIMEZONE}), which turns at ${DAY_STARTS_AT}. `
  + 'Read-only: nothing here can change or delete anything. '
  + 'A field that is null was not recorded or is not known — say so, and never fill it in: Meran has no place to record energy, difficulty or notes, '
  + 'and a plan is null until the phone has sent it or after a day that did not go to plan (the `note` says which).'

const SET_SCHEMA = {
  type: 'object',
  properties: {
    weight: { type: ['number', 'null'], description: 'Weight lifted; null for a bodyweight set.' },
    unit: { type: 'string', enum: ['kg'], description: 'Unit of the weight.' },
    reps: { type: 'integer', description: 'Repetitions (or seconds/minutes when reps_unit says so).' },
    reps_unit: { type: 'string', enum: ['seconds', 'minutes'], description: 'Present only for a timed set.' },
  },
  required: ['weight', 'reps'],
}
const WORKOUT_SCHEMA = {
  type: 'object',
  properties: {
    date: { type: 'string', description: 'Day of the session, YYYY-MM-DD (the user\'s local day).' },
    exercises: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Exercise name.' },
          name_ar: { type: 'string', description: 'The same exercise in Arabic, when known.' },
          sets: { type: 'array', items: SET_SCHEMA, description: 'The sets done, in order.' },
        },
        required: ['name', 'sets'],
      },
    },
  },
  required: ['date', 'exercises'],
}
// «إذا كانت مسجلة»: each is on every workout, and null when the app has no record of it.
const NOT_RECORDED_NOTE = 'null when not recorded. Meran has no place to record this today, so it is always null; never guess it.'
Object.assign(WORKOUT_SCHEMA.properties, {
  energy_before: { type: ['integer', 'null'], description: `Energy rating before the workout; ${NOT_RECORDED_NOTE}` },
  energy_after: { type: ['integer', 'null'], description: `Energy rating after the workout; ${NOT_RECORDED_NOTE}` },
  difficulty: { type: ['integer', 'null'], description: `How hard the workout felt; ${NOT_RECORDED_NOTE}` },
  notes: { type: ['string', 'null'], description: `The user\'s notes on the workout; ${NOT_RECORDED_NOTE}` },
})

const PLANNED_WORKOUT_SCHEMA = {
  type: ['object', 'null'],
  description: 'The planned workout of a workout day. null on a rest day, when the user has no plan in the app (he trains free), and when the plan is not known.',
  properties: {
    name: { type: ['string', 'null'], description: 'The plan\'s own name for the day, e.g. "Push A" — the type of workout.' },
    name_ar: { type: 'string', description: 'The type of workout in Arabic as the app prints it, when it has one (دفع، سحب، أرجل…).' },
    muscles: { type: 'array', items: { type: 'string' }, description: 'The muscle groups its exercises train, in order.' },
    exercises: {
      type: 'array',
      description: 'The planned exercises, in order, as the session will run them (his saved swaps and his own rep targets applied).',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Exercise name.' },
          name_ar: { type: 'string', description: 'The same exercise in Arabic, when known.' },
          sets: { type: ['integer', 'null'], description: 'Planned number of sets.' },
          reps_min: { type: ['integer', 'null'], description: 'Low end of the target reps for each set.' },
          reps_max: { type: ['integer', 'null'], description: 'High end of the target reps for each set.' },
          reps_unit: { type: 'string', enum: ['seconds', 'minutes'], description: 'Present only for a timed exercise: the target is a time, not reps.' },
        },
        required: ['name', 'sets', 'reps_min', 'reps_max'],
      },
    },
  },
}
const PLAN_ABOUT = {
  timezone: { type: 'string', description: `Always ${TIMEZONE}.` },
  day_starts_at: { type: 'string', description: `Meran's day turns at ${DAY_STARTS_AT} Riyadh time, not at midnight: a session at 1 a.m. belongs to the evening before.` },
  has_plan: { type: ['boolean', 'null'], description: 'Whether the user follows a plan in the app. false: the days are still workout or rest, with no planned exercises. null: not known.' },
  plan_status: {
    type: 'string', enum: ['current', 'projected', 'unknown'],
    description: 'current: the phone worked the plan out today. projected: it worked it out on an earlier day and every day since went as it expected. '
      + 'unknown: the phone has not sent a plan, or a day since did not go to plan — then kind, done and workout are null and must not be guessed.',
  },
  plan_synced_at: { type: ['string', 'null'], description: 'When the phone last sent its plan (ISO 8601), or null if it never has.' },
  note: { type: ['string', 'null'], description: 'Why something is null or projected, in plain words; null when there is nothing to add.' },
}
const TODAY_SCHEMA = {
  type: 'object',
  properties: {
    date: { type: 'string', description: 'Today in Riyadh as Meran counts it, YYYY-MM-DD.' },
    weekday: { type: 'string', description: 'The weekday of that date.' },
    kind: { type: ['string', 'null'], enum: ['workout', 'rest', null], description: 'Whether today is a workout day or a rest day. null when not known.' },
    done: { type: ['boolean', 'null'], description: 'On a workout day: whether a session has been saved today. null on a rest day and when not known.' },
    workout: PLANNED_WORKOUT_SCHEMA,
    ...PLAN_ABOUT,
  },
  required: ['date', 'kind', 'done', 'workout', 'plan_status'],
}
const UPCOMING_SCHEMA = {
  type: 'object',
  properties: {
    from: { type: 'string', description: 'The first day asked for (tomorrow in Riyadh), YYYY-MM-DD.' },
    days: {
      type: 'array',
      description: 'The days after today, in order. Empty when the plan is not known.',
      items: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD.' },
          weekday: { type: 'string' },
          kind: { type: 'string', enum: ['workout', 'rest'] },
          workout: PLANNED_WORKOUT_SCHEMA,
        },
        required: ['date', 'kind', 'workout'],
      },
    },
    count: { type: 'integer', description: 'How many days are in this answer.' },
    ...PLAN_ABOUT,
  },
  required: ['from', 'days', 'count', 'plan_status'],
}
const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    workouts: { type: 'array', items: WORKOUT_SCHEMA },
    count: { type: 'integer', description: 'How many workouts are in this answer.' },
    has_more: { type: 'boolean', description: 'True when more sessions exist past the limit.' },
  },
  required: ['workouts', 'count'],
}
// get_latest_workout's: the same, and the plan beside it (for a client that holds only the first two tools).
const LATEST_SCHEMA = {
  type: 'object',
  properties: {
    workouts: OUTPUT_SCHEMA.properties.workouts,
    count: OUTPUT_SCHEMA.properties.count,
    today_plan: { ...TODAY_SCHEMA, description: 'Today\'s plan, exactly as get_today_plan answers it: workout or rest, which workout, whether it is done, its planned exercises with sets and target reps — or nulls with a note saying why. Read from the plan the phone sent, never worked out from the sessions above.' },
    upcoming_schedule: { ...UPCOMING_SCHEMA, description: `The next ${UPCOMING_DEFAULT} days after today, exactly as get_upcoming_schedule answers them. Empty with a note when the plan is not known.` },
  },
  required: ['workouts', 'count'],
}
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const SECURITY = [{ type: 'oauth2', scopes: [SCOPE] }]

export const TOOLS = [
  {
    name: 'get_latest_workout',
    title: 'آخر حصة في مران',
    description: 'Read the most recent workout session saved in Meran (مران): its date and every exercise with its sets (weight in kg, reps). '
      + 'Also carries energy_before, energy_after, difficulty and notes, which are null when not recorded. '
      + `The same answer also holds today_plan (today in Riyadh: workout or rest, which workout, whether it is done, its planned exercises with sets and target reps) and upcoming_schedule (the next ${UPCOMING_DEFAULT} days), `
      + 'read from the plan the app sent — when the plan is not known they are null or empty with a note, never guessed. Read-only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: LATEST_SCHEMA,
    annotations: { title: 'آخر حصة في مران', ...READ_ONLY },
    securitySchemes: SECURITY,
    _meta: { securitySchemes: SECURITY },
  },
  {
    name: 'list_workouts_since',
    title: 'حصص مران من تاريخ',
    description: 'Read the workout sessions saved in Meran (مران) on or after a given day, oldest first: each with its date and every exercise with its sets (weight in kg, reps). '
      + 'Each also carries energy_before, energy_after, difficulty and notes, which are null when not recorded. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        since: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'First day to include, YYYY-MM-DD.' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: 'Most sessions to return (default 50).' },
      },
      required: ['since'],
      additionalProperties: false,
    },
    outputSchema: OUTPUT_SCHEMA,
    annotations: { title: 'حصص مران من تاريخ', ...READ_ONLY },
    securitySchemes: SECURITY,
    _meta: { securitySchemes: SECURITY },
  },
  {
    name: 'get_today_plan',
    title: 'خطة اليوم في مران',
    description: `Read today's plan in Meran (مران), by Riyadh time (Meran's day turns at ${DAY_STARTS_AT}): whether today is a workout day or a rest day, `
      + 'which workout (its name and muscle groups), whether it has been done, and the planned exercises with their sets and target reps. '
      + 'Anything not known is null with a note saying why — never guess it. Read-only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: TODAY_SCHEMA,
    annotations: { title: 'خطة اليوم في مران', ...READ_ONLY },
    securitySchemes: SECURITY,
    _meta: { securitySchemes: SECURITY },
  },
  {
    name: 'get_upcoming_schedule',
    title: 'الجدول الجاي في مران',
    description: 'Read the days after today in Meran (مران), in order: each a workout day or a rest day, and for a workout day which workout and its planned exercises with sets and target reps. '
      + 'The days are as the app expects them if each planned workout is done on its day; a missed or an extra workout moves the days after it. '
      + 'Empty with a note when the plan is not known — never guess it. For today itself use get_today_plan. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 1, maximum: UPCOMING_MAX, description: `How many days to return, starting tomorrow (default ${UPCOMING_DEFAULT}).` },
      },
      additionalProperties: false,
    },
    outputSchema: UPCOMING_SCHEMA,
    annotations: { title: 'الجدول الجاي في مران', ...READ_ONLY },
    securitySchemes: SECURITY,
    _meta: { securitySchemes: SECURITY },
  },
]

const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : null) } })
const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result })

/** A tool's answer in the shape both eras read: the JSON as text and as structuredContent. */
function toolResult(payload, isError = false) {
  return {
    content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
    ...(typeof payload === 'string' ? null : { structuredContent: payload }),
    isError,
  }
}

/** What the store holds of the plan, for plan.js — or { auth } when the token stopped being good. */
async function storedPlan(read, now) {
  let r
  try { r = await read({ mode: 'plan' }) } catch { r = { ok: false, error: 'unavailable' } }
  if (!r?.ok && r?.error === 'invalid_token') return { auth: true }
  // A store that cannot answer for the plan is «not known» and says so — not an error to guess around.
  if (!r?.ok) return { plan: null, syncedAt: null, sessionDays: [], now, unavailable: true }
  return { plan: r.plan ?? null, syncedAt: r.plan_updated_at || null, sessionDays: r.trained || [], now }
}

async function callTool(name, args, read, now) {
  if (name === 'get_today_plan' || name === 'get_upcoming_schedule') {
    const stored = await storedPlan(read, now)
    if (stored.auth) return { auth: true }
    if (name === 'get_today_plan') return { result: toolResult(todayPlan(stored)) }
    const days = args?.days
    if (days !== undefined && !(Number.isInteger(days) && days >= 1 && days <= UPCOMING_MAX)) {
      return { result: toolResult(`\`days\` must be a whole number from 1 to ${UPCOMING_MAX}.`, true) }
    }
    return { result: toolResult(upcomingSchedule({ ...stored, days: days ?? UPCOMING_DEFAULT })) }
  }
  if (name === 'get_latest_workout') {
    const r = await read({ mode: 'latest' })
    if (!r.ok) return { auth: true }
    const workouts = (r.workouts || []).map(answerWorkout).filter(Boolean)
    // The plan beside it, by the plan tools' own functions — for a client
    // whose list of tools is still the first two. Never read off the
    // sessions above: with no plan to answer from, it says so.
    const stored = await storedPlan(read, now)
    if (stored.auth) return { auth: true }
    return { result: toolResult({
      workouts, count: workouts.length,
      today_plan: todayPlan(stored),
      upcoming_schedule: upcomingSchedule({ ...stored, days: UPCOMING_DEFAULT }),
    }) }
  }
  if (name === 'list_workouts_since') {
    const since = typeof args?.since === 'string' ? args.since.trim() : ''
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(Date.parse(`${since}T00:00:00Z`))) {
      return { result: toolResult('`since` must be a day written as YYYY-MM-DD, for example 2026-12-01.', true) }
    }
    const limit = Number.isInteger(args?.limit) ? Math.min(200, Math.max(1, args.limit)) : 50
    const r = await read({ mode: 'since', since, limit })
    if (!r.ok) return r.error === 'invalid_token' ? { auth: true } : { result: toolResult('Could not read the log for that day.', true) }
    const workouts = (r.workouts || []).map(answerWorkout).filter(Boolean)
    return { result: toolResult({ workouts, count: workouts.length, has_more: !!r.more }) }
  }
  return { unknown: true }
}

/**
 * One MCP POST.
 * @param {object} o
 * @param {any} o.message   the parsed JSON body
 * @param {object} o.headers  lower-cased request headers
 * @param {(q: object) => Promise<object>} o.read  reads with the caller's token
 * @param {number} [o.now]  the moment «today» is read at
 * @returns {Promise<{ status: number, body?: object, auth?: boolean }>}  `auth`: the token stopped being good
 */
export async function handleMcp({ message, headers = {}, read, now = Date.now() }) {
  if (Array.isArray(message) || !message || typeof message !== 'object' || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return { status: 400, body: rpcError(message?.id, -32600, 'Invalid Request') }
  }
  const { id, method, params } = message
  const isNotification = id === undefined || id === null
  const headerVersion = headers['mcp-protocol-version'] || null
  const metaVersion = params?._meta?.[META_VERSION] || null

  // Which era: a version in `_meta` (or the modern one in the header) is a
  // modern request; everything else is the handshake era.
  if (metaVersion && headerVersion && metaVersion !== headerVersion) {
    return { status: 400, body: rpcError(id, -32020, `Header mismatch: MCP-Protocol-Version header value '${headerVersion}' does not match body value '${metaVersion}'`) }
  }
  const version = metaVersion || headerVersion
  const modern = version === MODERN
  if (version && !SUPPORTED.includes(version) && method !== 'initialize') {
    return { status: 400, body: rpcError(id, -32022, 'Unsupported protocol version', { supported: SUPPORTED, requested: version }) }
  }
  if (modern) {
    const m = headers['mcp-method']
    if (m && m !== method) return { status: 400, body: rpcError(id, -32020, `Header mismatch: Mcp-Method header value '${m}' does not match body value '${method}'`) }
    const n = headers['mcp-name']
    if (method === 'tools/call' && n && decodeHeader(n) !== params?.name) {
      return { status: 400, body: rpcError(id, -32020, `Header mismatch: Mcp-Name header value '${n}' does not match body value '${params?.name}'`) }
    }
  }
  if (isNotification) return { status: 202 }

  const done = (result) => ({
    status: 200,
    body: rpcResult(id, modern ? { resultType: 'complete', ...result, _meta: { ...result._meta, [META_SERVER]: SERVER_INFO } } : result),
  })

  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion
      return { status: 200, body: rpcResult(id, {
        protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      }) }
    }
    case 'server/discover':
      return done({ supportedVersions: SUPPORTED, capabilities: { tools: {} }, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: 'public' })
    case 'ping':
      return done({})
    case 'tools/list':
      return done({ tools: TOOLS, ...(modern ? { ttlMs: 3600000, cacheScope: 'public' } : null) })
    case 'tools/call': {
      if (!params || typeof params.name !== 'string') return { status: 200, body: rpcError(id, -32602, 'Invalid params: a tool name is required') }
      const out = await callTool(params.name, params.arguments, read, now)
      if (out.auth) return { status: 401, auth: true }
      if (out.unknown) return { status: 200, body: rpcError(id, -32602, `Unknown tool: ${params.name}`) }
      return done(out.result)
    }
    default:
      return { status: modern ? 404 : 200, body: rpcError(id, -32601, `Method not found: ${method}`) }
  }
}

// `=?base64?…?=`: how a 2026-07-28 client sends a header value that is not plain ASCII.
function decodeHeader(v) {
  const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v)
  if (!m) return v
  try { return Buffer.from(m[1], 'base64').toString('utf8') } catch { return v }
}

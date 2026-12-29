// ── What an assistant can ask Meran ───────────────────────────
//
// A Model Context Protocol server with five read-only tools:
//   get_latest_workout            the newest saved session
//   list_workouts_since(since)    sessions on or after a day, oldest first
//   get_today_plan                today in Riyadh: workout or rest, which
//                                 workout, whether it is done, what it holds
//   get_upcoming_schedule(days)   the days after today, the same way
//   get_active_workout            the session he has just started, if the
//                                 phone has said so: when, and what it holds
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
// 28 Dec: «بدأ التمرين». When he presses start in Meran the phone says so,
// and get_active_workout answers it — and, for the same reason as above,
// so does `active_workout` inside get_latest_workout. Nothing is pushed
// to an assistant: it learns of a started session when it asks.
//
// 29 Dec: «ابا دوت يقدر يتحكم بالتطبيق» — his plan, today's weights, his
// settings; «كله بموافقتي». Six more tools, and they are the first that
// are not reads: four FILE A REQUEST (propose_plan_edit, propose_new_plan,
// propose_today_weights, propose_settings), one reads how its requests
// ended, one takes a waiting one back. Filing changes nothing: the phone
// shows the request and applies it only on his approval, by the app's own
// rules. They need the scope «changes.propose», which he grants — or not —
// on the consent page; a link with reading only is told so, in words.
// There is still no tool that touches his saved log.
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
import { activeWorkout, STALE_AFTER_HOURS } from './active.js'
import { checkRequest, REQUEST_VERSION, REQUEST_LIMITS, PLAN_OPS } from './shape.js'
import { answerRequest, answerRequests, requestTtl, PROPOSE_SCOPE, scopeHas } from './requests.js'
import { appDay } from './plan.js'

export const SERVER_INFO = { name: 'meran-workouts', title: 'مران — سجل التمارين', version: '1.4.0' }
export const MODERN = '2026-07-28'
export const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26']
export const SUPPORTED = [MODERN, ...LEGACY]
export const SCOPE = 'workouts.read'

const META_VERSION = 'io.modelcontextprotocol/protocolVersion'
const META_SERVER = 'io.modelcontextprotocol/serverInfo'

const INSTRUCTIONS = 'Meran (مران) is the user\'s own gym app. These tools read three things from it, and — if the user allowed it — ask for changes. '
  + '(1) The workout sessions the user saved: the date, and for each exercise its sets with weight (kg) and reps — '
  + 'get_latest_workout for the most recent session, list_workouts_since for everything from a given day on. '
  + '(2) The plan as the app works it out: get_today_plan says whether today is a workout or a rest day, which workout, '
  + 'whether it is done, and its planned exercises with sets and target reps; get_upcoming_schedule gives the days after today the same way. '
  + '(3) Whether he has a workout running: get_active_workout says if the phone reported that a session started («ابدأ التمرين»), when (Riyadh time), and the exercises it started with — '
  + 'the same is in get_latest_workout as active_workout. Nothing is pushed: you learn of a started session when you ask. '
  + `«Today» is Meran\'s day in Riyadh (${TIMEZONE}), which turns at ${DAY_STARTS_AT}. `
  + '(4) Asking for a change: propose_plan_edit, propose_new_plan, propose_today_weights and propose_settings each FILE A REQUEST. '
  + 'A request changes nothing by itself: the user sees it in the Meran app on his phone and approves or refuses it there, and only then is it applied. '
  + 'So never tell him a change is done because you filed it — say it is waiting for his approval in Meran, and read list_change_requests (or change_requests in get_latest_workout) to learn how it ended. '
  + 'Nothing here can touch his saved workouts, his streak or his rest days. '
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
// A request for a change, as its assistant reads it back (requests.js).
const REQUEST_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Names the request, for list_change_requests and withdraw_change_request.' },
    kind: { type: 'string', enum: ['plan_edit', 'new_plan', 'today_weights', 'settings'] },
    status: {
      type: 'string', enum: ['pending', 'applied', 'rejected', 'failed', 'expired', 'withdrawn'],
      description: 'pending: waiting for him in the app, nothing changed yet. applied: he approved it and it was applied. rejected: he refused it. '
        + 'failed: he approved it but the app could not apply it as asked (see reason). expired: not answered in time. withdrawn: taken back. Only "applied" means anything changed.',
    },
    status_meaning: { type: 'string', description: 'The status in plain words.' },
    reason: { type: ['string', 'null'], description: 'For failed: why the app could not apply it. For applied: set only when it was applied in part, saying which part was not.' },
    summary: { type: 'string', description: 'What was asked, in a line.' },
    asked: { type: 'object', description: 'What was asked, as it was filed.' },
    note: { type: ['string', 'null'], description: 'The note you sent with it.' },
    created_at: { type: ['string', 'null'], description: 'Riyadh time (ISO 8601, +03:00).' },
    expires_at: { type: ['string', 'null'], description: 'While pending: when it lapses if he has not answered. Riyadh time.' },
    resolved_at: { type: ['string', 'null'], description: 'When it ended. Riyadh time.' },
  },
  required: ['id', 'kind', 'status'],
}
const REQUESTS_SCHEMA = {
  type: 'object',
  properties: {
    requests: { type: 'array', items: REQUEST_SCHEMA, description: 'The requests this connection filed, newest first.' },
    count: { type: 'integer' },
    pending: { type: 'integer', description: 'How many are still waiting for him.' },
    can_propose: { type: 'boolean', description: 'Whether this connection may file requests at all. false: it may only read.' },
    note: { type: ['string', 'null'] },
  },
  required: ['requests', 'count', 'can_propose'],
}
const FILED_SCHEMA = {
  type: 'object',
  properties: {
    request: REQUEST_SCHEMA,
    message: { type: 'string', description: 'What to tell the user: it is waiting for his approval in the Meran app.' },
  },
  required: ['request', 'message'],
}
// get_latest_workout's: the same, and the plan beside it (for a client that holds only the first two tools).
const ACTIVE_SCHEMA = {
  type: 'object',
  properties: {
    status: {
      type: 'string', enum: ['active', 'unconfirmed', 'finished', 'cancelled', 'none', 'unknown'],
      description: 'active: the phone reported that a session started and has not reported its end. '
        + `unconfirmed: it reported the start more than ${STALE_AFTER_HOURS} hours ago and nothing since — do not take it as running. `
        + 'finished: the last reported session ended and was saved. cancelled: it ended with nothing saved. '
        + 'none: the phone has reported no session at all. unknown: could not be read just now.',
    },
    in_progress: { type: ['boolean', 'null'], description: 'true only for status active; false once the phone reported the end; null when it is not known.' },
    session_id: { type: ['string', 'null'], description: 'Names this session — the same while it runs and when it ends — so a start can be told from one already seen.' },
    started_at: { type: ['string', 'null'], description: 'When the session started, Riyadh time (ISO 8601, +03:00).' },
    date: { type: ['string', 'null'], description: 'Meran\'s day in Riyadh the session belongs to (the day it started), YYYY-MM-DD.' },
    minutes_since_start: { type: ['integer', 'null'], description: 'Minutes from the start until now.' },
    ended_at: { type: ['string', 'null'], description: 'When it ended, Riyadh time — for finished and cancelled.' },
    workout: { ...PLANNED_WORKOUT_SCHEMA, description: 'The session as it started: the plan day\'s name and kind, its muscles, and its exercises with sets and target reps (no weights). null for a free session with nothing in it yet, and once the session has ended.' },
    last_finished: {
      type: ['object', 'null'],
      description: 'The last session he saved and ended in the app («احفظ وأنهِ»): its session_id, started_at and ended_at (Riyadh time) and its date. '
        + 'Set only when a session is saved — never by one he dropped or backed out of — and kept when another session starts or is dropped after it. null when the phone has reported none. '
        + 'To notice that he has just finished a workout, watch for a session_id here that you have not seen.',
      properties: {
        session_id: { type: 'string' },
        started_at: { type: ['string', 'null'], description: 'Riyadh time (ISO 8601, +03:00).' },
        ended_at: { type: ['string', 'null'], description: 'Riyadh time (ISO 8601, +03:00).' },
        date: { type: 'string', description: 'Meran\'s day in Riyadh it belongs to, YYYY-MM-DD.' },
      },
      required: ['session_id', 'ended_at'],
    },
    reported_at: { type: ['string', 'null'], description: 'When the phone last reported, Riyadh time.' },
    timezone: { type: 'string', description: `Always ${TIMEZONE}.` },
    day_starts_at: { type: 'string', description: `Meran's day turns at ${DAY_STARTS_AT} Riyadh time, not at midnight.` },
    note: { type: ['string', 'null'], description: 'What the status means in plain words, or why nothing is known; null when there is nothing to add.' },
  },
  required: ['status', 'in_progress', 'session_id', 'started_at', 'workout'],
}
const LATEST_SCHEMA = {
  type: 'object',
  properties: {
    workouts: OUTPUT_SCHEMA.properties.workouts,
    count: OUTPUT_SCHEMA.properties.count,
    today_plan: { ...TODAY_SCHEMA, description: 'Today\'s plan, exactly as get_today_plan answers it: workout or rest, which workout, whether it is done, its planned exercises with sets and target reps — or nulls with a note saying why. Read from the plan the phone sent, never worked out from the sessions above.' },
    upcoming_schedule: { ...UPCOMING_SCHEMA, description: `The next ${UPCOMING_DEFAULT} days after today, exactly as get_upcoming_schedule answers them. Empty with a note when the plan is not known.` },
    active_workout: { ...ACTIVE_SCHEMA, description: 'Whether he has a workout running right now, exactly as get_active_workout answers it: status active when the phone reported that he pressed «ابدأ التمرين», with the time and the exercises it started with. Reported by the phone, never inferred from the sessions above.' },
    change_requests: { ...REQUESTS_SCHEMA, description: 'The last few change requests this connection filed and how each ended, as list_change_requests answers them. Only "applied" means he approved it and something changed.' },
  },
  required: ['workouts', 'count'],
}
const NOTE_PROP = { type: 'string', maxLength: REQUEST_LIMITS.note, description: 'A short note to the user on why you ask, in his language. He reads it on the request in the app.' }
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
// Filing a request is not a read, and it is not destructive: nothing of his changes until he approves it in the app.
const FILES_REQUEST = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
const SECURITY = [{ type: 'oauth2', scopes: [SCOPE] }]
const SECURITY_PROPOSE = [{ type: 'oauth2', scopes: [PROPOSE_SCOPE] }]
const APPROVAL = 'This files a request and changes nothing by itself: the user sees it in the Meran app and approves or refuses it there. Tell him it is waiting for his approval in Meran — never that it is done.'

export const TOOLS = [
  {
    name: 'get_latest_workout',
    title: 'آخر حصة في مران',
    description: 'Read the most recent workout session saved in Meran (مران): its date and every exercise with its sets (weight in kg, reps). '
      + 'Also carries energy_before, energy_after, difficulty and notes, which are null when not recorded. '
      + `The same answer also holds today_plan (today in Riyadh: workout or rest, which workout, whether it is done, its planned exercises with sets and target reps) and upcoming_schedule (the next ${UPCOMING_DEFAULT} days), `
      + 'read from the plan the app sent — when the plan is not known they are null or empty with a note, never guessed. '
      + 'And active_workout: whether a session is running right now (status active once he pressed start in the app), when it started and what it holds — '
      + 'and its last_finished: the last session he saved and ended, to notice a workout he has just finished. Read-only.',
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
  {
    name: 'get_active_workout',
    title: 'الحصة الشغّالة في مران',
    description: 'Read whether the user has a workout running in Meran (مران) right now. status is "active" once he has pressed «ابدأ التمرين» in the app and the phone reported it: '
      + 'then started_at (Riyadh time), minutes_since_start, and workout — the session as it started, with its exercises, sets and target reps (no weights). '
      + 'When he saves and ends it, status is "finished" and last_finished names that session; a session he drops is "cancelled" and leaves last_finished as it was. '
      + `A start older than ${STALE_AFTER_HOURS} hours with no word since is "unconfirmed", and "none" means the phone has reported no session — never take either as running. `
      + 'Nothing is pushed: this answers when asked. Read-only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: ACTIVE_SCHEMA,
    annotations: { title: 'الحصة الشغّالة في مران', ...READ_ONLY },
    securitySchemes: SECURITY,
    _meta: { securitySchemes: SECURITY },
  },
  {
    name: 'propose_plan_edit',
    title: 'اقترح تعديل على خطتي',
    description: 'Ask to change rows of the user\'s training plan in Meran (مران): the sets, target reps or rest of an exercise on a plan day, swapping an exercise for another, adding one, removing one, or moving one. '
      + 'Name the plan day and the exercise exactly as get_today_plan and get_upcoming_schedule give them. Several changes can go in one request; they are applied together or not at all. '
      + APPROVAL,
    inputSchema: {
      type: 'object',
      properties: {
        changes: {
          type: 'array', minItems: 1, maxItems: REQUEST_LIMITS.changes,
          items: {
            type: 'object',
            properties: {
              op: { type: 'string', enum: PLAN_OPS, description: 'set_sets (sets) · set_reps (reps_min, reps_max) · set_rest (rest_seconds) · swap (to) · add (the exercise named is added to the day; sets, muscle optional) · remove · move (position).' },
              day: { type: 'string', description: 'The plan day\'s name, e.g. "Push A" — as workout.name in get_today_plan / get_upcoming_schedule.' },
              exercise: { type: 'string', description: 'The exercise\'s name on that day (for add: the exercise to add).' },
              sets: { type: 'integer', minimum: REQUEST_LIMITS.sets[0], maximum: REQUEST_LIMITS.sets[1] },
              reps_min: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1] },
              reps_max: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1] },
              rest_seconds: { type: 'integer', minimum: REQUEST_LIMITS.rest[0], maximum: REQUEST_LIMITS.rest[1] },
              to: { type: 'string', description: 'For swap: the exercise to put in its place.' },
              muscle: { type: 'string', description: 'For add, when the exercise may not be in Meran\'s catalogue: one of Chest, Back, Shoulders, Biceps, Triceps, Legs, Core, Cardio.' },
              position: { type: 'integer', minimum: 1, description: 'For move: the place in the day, counted from 1.' },
            },
            required: ['op', 'day', 'exercise'],
            additionalProperties: false,
          },
        },
        note: NOTE_PROP,
      },
      required: ['changes'],
      additionalProperties: false,
    },
    outputSchema: FILED_SCHEMA,
    annotations: { title: 'اقترح تعديل على خطتي', ...FILES_REQUEST },
    securitySchemes: SECURITY_PROPOSE,
    _meta: { securitySchemes: SECURITY_PROPOSE },
  },
  {
    name: 'propose_new_plan',
    title: 'اقترح خطة جديدة',
    description: 'Ask to replace the user\'s whole training plan in Meran (مران) with a new one: its days in order, each with its exercises, their sets and, if you wish, target reps and rest. '
      + 'Replacing a plan is a change of plan by the app\'s own rules: it restarts the plan at its first day and may cost him his streak — the app tells him so before he approves. For small changes use propose_plan_edit instead. '
      + APPROVAL,
    inputSchema: {
      type: 'object',
      properties: {
        plan: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 40, description: 'The plan\'s name.' },
            days: {
              type: 'array', minItems: 1, maxItems: REQUEST_LIMITS.planDays,
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string', maxLength: 40, description: 'The day\'s name, e.g. "Push", "Pull", "Legs".' },
                  exercises: {
                    type: 'array', minItems: 1, maxItems: REQUEST_LIMITS.dayExercises,
                    items: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                        sets: { type: 'integer', minimum: REQUEST_LIMITS.sets[0], maximum: REQUEST_LIMITS.sets[1], description: 'Default 3.' },
                        reps_min: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1] },
                        reps_max: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1] },
                        rest_seconds: { type: 'integer', minimum: REQUEST_LIMITS.rest[0], maximum: REQUEST_LIMITS.rest[1] },
                        muscle: { type: 'string', description: 'When the exercise may not be in Meran\'s catalogue: one of Chest, Back, Shoulders, Biceps, Triceps, Legs, Core, Cardio.' },
                      },
                      required: ['name'],
                      additionalProperties: false,
                    },
                  },
                },
                required: ['name', 'exercises'],
                additionalProperties: false,
              },
            },
          },
          required: ['days'],
          additionalProperties: false,
        },
        note: NOTE_PROP,
      },
      required: ['plan'],
      additionalProperties: false,
    },
    outputSchema: FILED_SCHEMA,
    annotations: { title: 'اقترح خطة جديدة', ...FILES_REQUEST },
    securitySchemes: SECURITY_PROPOSE,
    _meta: { securitySchemes: SECURITY_PROPOSE },
  },
  {
    name: 'propose_today_weights',
    title: 'اقترح أوزان حصة اليوم',
    description: 'Ask to set the weight (kg) and/or reps of exercises in today\'s session in Meran (مران): once he approves, they are filled in on the sets he has not done yet — in the session running now, or the one he starts today. '
      + 'Name the exercises as get_active_workout or get_today_plan give them. It is for today only and lapses when Meran\'s day turns (03:00 Riyadh). You do not see whether he is in a deload; the app shows him its own number beside yours. '
      + APPROVAL,
    inputSchema: {
      type: 'object',
      properties: {
        exercises: {
          type: 'array', minItems: 1, maxItems: REQUEST_LIMITS.todayExercises,
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              weight: { type: 'number', minimum: REQUEST_LIMITS.weight[0], maximum: REQUEST_LIMITS.weight[1], description: 'Kilograms, for every set not done yet.' },
              reps: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1], description: 'Reps to aim for on every set not done yet.' },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
        note: NOTE_PROP,
      },
      required: ['exercises'],
      additionalProperties: false,
    },
    outputSchema: FILED_SCHEMA,
    annotations: { title: 'اقترح أوزان حصة اليوم', ...FILES_REQUEST },
    securitySchemes: SECURITY_PROPOSE,
    _meta: { securitySchemes: SECURITY_PROPOSE },
  },
  {
    name: 'propose_settings',
    title: 'اقترح تغيير في الإعدادات',
    description: 'Ask to change the user\'s training settings in Meran (مران): his general rep target, how many days a week he trains, starting or ending a deload, or skipping today\'s plan day. Give only what you want changed. '
      + 'Changing the days a week may cost him his streak by the app\'s rules, and skipping a plan day does not excuse today\'s workout — the app tells him both before he approves. '
      + APPROVAL,
    inputSchema: {
      type: 'object',
      properties: {
        rep_target: {
          type: 'object',
          properties: {
            min: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1] },
            max: { type: 'integer', minimum: REQUEST_LIMITS.reps[0], maximum: REQUEST_LIMITS.reps[1] },
          },
          required: ['min', 'max'], additionalProperties: false,
          description: 'The rep range every exercise aims for, except those he gave a range of their own.',
        },
        days_per_week: { type: 'integer', enum: REQUEST_LIMITS.daysPerWeek },
        deload: {
          type: 'object',
          properties: {
            action: { type: 'string', enum: ['start', 'end'] },
            days: { type: 'integer', minimum: REQUEST_LIMITS.deloadDays[0], maximum: REQUEST_LIMITS.deloadDays[1], description: 'For start.' },
            percent: { type: 'integer', minimum: REQUEST_LIMITS.deloadPercent[0], maximum: REQUEST_LIMITS.deloadPercent[1], description: 'For start: how much lighter the weights are.' },
          },
          required: ['action'], additionalProperties: false,
        },
        skip_today: { type: 'boolean', description: 'true: move the plan on to its next day.' },
        note: NOTE_PROP,
      },
      additionalProperties: false,
    },
    outputSchema: FILED_SCHEMA,
    annotations: { title: 'اقترح تغيير في الإعدادات', ...FILES_REQUEST },
    securitySchemes: SECURITY_PROPOSE,
    _meta: { securitySchemes: SECURITY_PROPOSE },
  },
  {
    name: 'list_change_requests',
    title: 'طلباتي في مران',
    description: 'Read the change requests this connection filed in Meran (مران), newest first, and how each ended: pending (still waiting for the user in the app), applied, rejected, failed (with the reason), expired or withdrawn. '
      + 'Only "applied" means anything was changed. Read-only.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', minimum: 1, maximum: 30, description: 'Most requests to return (default 10).' } },
      additionalProperties: false,
    },
    outputSchema: REQUESTS_SCHEMA,
    annotations: { title: 'طلباتي في مران', ...READ_ONLY },
    securitySchemes: SECURITY,
    _meta: { securitySchemes: SECURITY },
  },
  {
    name: 'withdraw_change_request',
    title: 'اسحب طلب',
    description: 'Take back a change request you filed in Meran (مران) that is still waiting for the user. Changes nothing of his; a request already answered cannot be taken back.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'The request\'s id.' } },
      required: ['id'],
      additionalProperties: false,
    },
    outputSchema: { type: 'object', properties: { withdrawn: { type: 'boolean' }, id: { type: 'string' }, message: { type: 'string' } }, required: ['withdrawn'] },
    annotations: { title: 'اسحب طلب', ...FILES_REQUEST, idempotentHint: true },
    securitySchemes: SECURITY_PROPOSE,
    _meta: { securitySchemes: SECURITY_PROPOSE },
  },
]

/** The names of the tools that file or take back a request — the only ones that are not reads. */
export const REQUEST_TOOLS = ['propose_plan_edit', 'propose_new_plan', 'propose_today_weights', 'propose_settings', 'withdraw_change_request']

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

/** What the store holds of the plan and of a started session, for plan.js and active.js — or { auth } when the token stopped being good. */
async function storedPlan(read, now) {
  let r
  try { r = await read({ mode: 'plan' }) } catch { r = { ok: false, error: 'unavailable' } }
  if (!r?.ok && r?.error === 'invalid_token') return { auth: true }
  // A store that cannot answer for the plan is «not known» and says so — not an error to guess around.
  if (!r?.ok) return { plan: null, syncedAt: null, sessionDays: [], now, unavailable: true, active: null, reportedAt: null, finished: null, requests: [] }
  return {
    plan: r.plan ?? null, syncedAt: r.plan_updated_at || null, sessionDays: r.trained || [], now,
    active: r.active ?? null, reportedAt: r.active_updated_at || null, finished: r.finished ?? null,
    requests: r.requests || [],
  }
}

const READ_ONLY_LINK = 'This connection may only read Meran: the user did not allow it to ask for changes. '
  + 'To allow it, he removes Meran from ChatGPT and adds it again, and on Meran\'s page leaves «يقترح تغييرات» ticked. Nothing was filed.'
const WHY_NOT = {
  insufficient_scope: READ_ONLY_LINK,
  full: 'Ten requests are already waiting for him in the app. Wait for him to answer some (list_change_requests), or take one back (withdraw_change_request). Nothing was filed.',
  busy: 'Too many requests in a short time. Try again later. Nothing was filed.',
}

/** The request one of the propose tools was called for, in the shape shape.js checks — or the problem with the arguments. */
function requestFrom(name, args, now) {
  const a = args && typeof args === 'object' ? args : {}
  const base = { v: REQUEST_VERSION, note: a.note }
  if (name === 'propose_plan_edit') return { ...base, kind: 'plan_edit', changes: a.changes }
  if (name === 'propose_new_plan') return { ...base, kind: 'new_plan', plan: a.plan }
  // «Today» is Meran's day in Riyadh at the moment of asking: the phone applies it to that day and no other.
  if (name === 'propose_today_weights') return { ...base, kind: 'today_weights', date: appDay(now), exercises: a.exercises }
  return {
    ...base, kind: 'settings',
    rep_target: a.rep_target, days_per_week: a.days_per_week, deload: a.deload, skip_day: a.skip_today === true ? true : undefined,
  }
}

async function callTool(name, args, read, now, { requests = null, scope = '' } = {}) {
  if (['propose_plan_edit', 'propose_new_plan', 'propose_today_weights', 'propose_settings'].includes(name)) {
    if (!scopeHas(scope, PROPOSE_SCOPE) || !requests) return { result: toolResult(READ_ONLY_LINK, true) }
    const checked = checkRequest(requestFrom(name, args, now))
    if (!checked.ok) return { result: toolResult(`The request was not filed: ${checked.problems.join(' ')}`, true) }
    const r = await requests.file(checked.data, requestTtl(checked.data.kind, now))
    if (!r?.ok) {
      if (r?.error === 'invalid_token') return { auth: true }
      return { result: toolResult(WHY_NOT[r?.error] || 'The request could not be filed just now. Nothing was changed. Try again in a moment.', true) }
    }
    const request = answerRequest({ id: r.id, data: checked.data, status: 'pending', created_at: new Date(now).toISOString(), expires_at: r.expires_at, resolved_at: null })
    return { result: toolResult({
      request,
      message: 'Filed. It is now waiting for the user\'s approval in the Meran app on his phone — he sees it when the app is open. Nothing has changed yet: do not tell him it is done. Check list_change_requests later to learn whether he approved it.',
    }) }
  }
  if (name === 'list_change_requests') {
    const limit = Number.isInteger(args?.limit) ? Math.min(30, Math.max(1, args.limit)) : 10
    let r
    try { r = requests ? await requests.list(limit) : { ok: false } } catch { r = { ok: false } }
    if (!r?.ok && r?.error === 'invalid_token') return { auth: true }
    return { result: toolResult(answerRequests({ rows: r?.ok ? r.requests : [], scope, unavailable: !r?.ok })) }
  }
  if (name === 'withdraw_change_request') {
    if (!scopeHas(scope, PROPOSE_SCOPE) || !requests) return { result: toolResult(READ_ONLY_LINK, true) }
    const id = typeof args?.id === 'string' ? args.id.trim() : ''
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return { result: toolResult('`id` must be a request id, as list_change_requests gives it.', true) }
    const r = await requests.withdraw(id)
    if (!r?.ok && r?.error === 'invalid_token') return { auth: true }
    if (!r?.ok && r?.error === 'insufficient_scope') return { result: toolResult(READ_ONLY_LINK, true) }
    return { result: toolResult(r?.ok
      ? { withdrawn: true, id, message: 'Taken back. Nothing was changed.' }
      : { withdrawn: false, id, message: 'No request of yours with that id is still waiting: it was already answered, lapsed, or was taken back.' }) }
  }
  if (name === 'get_active_workout') {
    const stored = await storedPlan(read, now)
    if (stored.auth) return { auth: true }
    return { result: toolResult(activeWorkout(stored)) }
  }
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
      // «بدأ التمرين», the same way: what the phone reported, as get_active_workout answers it.
      active_workout: activeWorkout(stored),
      // And how the requests this connection filed ended (the last few) — list_change_requests' answer.
      change_requests: answerRequests({ rows: stored.requests, scope, unavailable: !!stored.unavailable }),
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
 * @param {object} [o.requests]  files, lists and takes back requests with the caller's token ({ file, list, withdraw })
 * @param {string} [o.scope]  what the caller's token was granted
 * @returns {Promise<{ status: number, body?: object, auth?: boolean }>}  `auth`: the token stopped being good
 */
export async function handleMcp({ message, headers = {}, read, now = Date.now(), requests = null, scope = '' }) {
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
      const out = await callTool(params.name, params.arguments, read, now, { requests, scope })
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

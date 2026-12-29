// ── Requests an assistant filed, as it is answered about them ──
//
// Hamza (29 Dec): the assistant may ask for changes — to his plan, to the
// weights of today's session, to his settings — and «كله بموافقتي»:
// nothing is applied until he approves it in Meran. A request is a row
// that waits for the phone (schema.sql `requests`); this file says what an
// assistant reads back about its own: where each stands, in plain words,
// with Riyadh's times. It never reports a request as applied on anything
// but the phone's own word.
// Pure: no storage, no network.

import { cleanRequest, cleanOutcome } from './shape.js'
import { riyadhTime } from './active.js'

export const PROPOSE_SCOPE = 'changes.propose'
export const scopeHas = (scope, want) => String(scope || '').split(/\s+/).includes(want)

const DAY = 86400000
const HOUR = 3600000
/** How long a request waits for him: three days — today's weights only until Meran's day turns (03:00 Riyadh). */
export function requestTtl(kind, now = Date.now()) {
  if (kind !== 'today_weights') return 3 * 86400
  // 03:00 in Riyadh is 00:00 UTC: the next UTC midnight.
  const left = Math.ceil((Math.floor(now / DAY) * DAY + DAY - now) / 1000)
  return Math.max(600, left)
}

const WORDS = {
  pending: 'Waiting for the user to approve or refuse it in the Meran app. He sees it when the app is open on his phone; nothing has changed yet.',
  applied: 'He approved it in the app and it was applied.',
  rejected: 'He refused it in the app. Nothing was changed.',
  failed: 'He approved it, but the app could not apply it as asked. Nothing was changed.',
  expired: 'It was not answered in time. Nothing was changed.',
  withdrawn: 'It was taken back before he answered. Nothing was changed.',
}

/** One line on what was asked, for a list. */
function summary(d) {
  if (d.kind === 'plan_edit') return `${d.changes.length} change${d.changes.length === 1 ? '' : 's'} to the plan`
  if (d.kind === 'new_plan') return `a new plan${d.plan.name ? ` «${d.plan.name}»` : ''}, ${d.plan.days.length} day${d.plan.days.length === 1 ? '' : 's'}`
  if (d.kind === 'today_weights') return `weights for ${d.date}: ${d.exercises.length} exercise${d.exercises.length === 1 ? '' : 's'}`
  const parts = []
  if (d.rep_target) parts.push(`rep target ${d.rep_target.min}–${d.rep_target.max}`)
  if (d.days_per_week) parts.push(`${d.days_per_week} days a week`)
  if (d.deload) parts.push(d.deload.action === 'start' ? `start a deload (${d.deload.days} days, ${d.deload.percent}%)` : 'end the deload')
  if (d.skip_day) parts.push('skip today\'s plan day')
  return parts.join('; ')
}

/** A stored request as its assistant reads it — or null for a row that is not one. */
export function answerRequest(row) {
  const d = cleanRequest(row?.data)
  if (!d || typeof row.id !== 'string' || !(row.status in WORDS)) return null
  const { v, kind, note = null, ...asked } = d
  return {
    id: row.id,
    kind,
    status: row.status,
    status_meaning: WORDS[row.status],
    // Why it could not be applied — or, for one applied in part, which part was not.
    reason: row.status === 'failed' || row.status === 'applied' ? cleanOutcome(row.result)?.reason || null : null,
    summary: summary(d),
    asked,
    note,
    created_at: riyadhTime(row.created_at),
    expires_at: row.status === 'pending' ? riyadhTime(row.expires_at) : null,
    resolved_at: riyadhTime(row.resolved_at),
  }
}

/** list_change_requests' answer (and get_latest_workout's `change_requests`). */
export function answerRequests({ rows = [], scope = '', unavailable = false }) {
  const can = scopeHas(scope, PROPOSE_SCOPE)
  const requests = unavailable ? [] : (Array.isArray(rows) ? rows : []).map(answerRequest).filter(Boolean)
  return {
    requests,
    count: requests.length,
    pending: requests.filter(r => r.status === 'pending').length,
    can_propose: can,
    note: unavailable ? 'The requests could not be read from Meran\'s server just now.'
      : can ? null
        : 'This connection may only read. To ask for changes, the user reconnects Meran in ChatGPT and, on Meran\'s page, leaves «يقترح تغييرات» allowed.',
  }
}

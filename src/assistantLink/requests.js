// ── What the assistant asked to change — and what approving it would do ──
//
// Hamza (29 Dec): «ابا دوت يقدر يتحكم بالتطبيق بالكامل» — his plan
// («خطتي»), the weights of today's session, his settings; not his saved
// log; and «كله بموافقتي». So the assistant only ever files a request
// (server/assistant-link/shape.js says what one may hold), and this file
// is the other half: given a request and the app as it stands now, it
// works out — without changing anything — what approving it would do:
//
//   lines     what he reads on the request: each change, before → after
//   warnings  what it costs, said the way the app itself says it (a plan
//             switch or a change of days inside thirty days ends the
//             streak; weights sent during a deload go past it; a skipped
//             plan day still wants today's workout)
//   problem   why it cannot be applied as asked (a day or an exercise the
//             plan no longer has, …) — then nothing is applied at all
//   effects   what the app then does on «وافق», through its own handlers
//             (App.jsx): the same paths «خطتي», the builder and Settings
//             use, so the same rules hold
//
// The same function runs for what he is shown and again at the moment he
// approves, so what he approved is what is applied — or, if the app moved
// on in between, nothing is and the assistant is told why.
//
// A request names things by name: a plan day by its name, an exercise by
// its name (his aliases and remembered swaps understood). Free text from
// the assistant is only ever shown as its note, never acted on.
// Pure: no storage, no network.

import { cleanRequest } from '../../server/assistant-link/shape.js'
import { MUSCLE_GROUPS } from '../constants.js'
import { changeCooldownLeft, DAY_STATUS } from '../recovery.js'
import { REP_TARGETS, repTargetOf, DEFAULT_REP_TARGET } from '../progression.js'
import {
  findPlanRow, setRowSets, setRowReps, setRowRest, swapRow, addRow, removeRow, insertRow,
  effectiveRow, rotationOf, keysOf, DEFAULT_REST,
} from '../plan/view.js'
import { resolveDay } from '../plan/rotate.js'
import { validatePlan } from '../plan/validate.js'
import { arabicName } from '../exerciseMedia.js'
import { dayWord } from '../components/home/dayParts.js'
import { substitutedName } from '../utils.js'
import { EXERCISE_ALTERNATIVES } from '../constants.js'

/** Where an approved «أوزان اليوم» waits for a session that has not started yet. Per user; the old design never reads it. */
export const PREP_KEY = 'meran_assistant_prep'

const lc = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')
const kg = (n) => `${Number(n) % 1 === 0 ? Number(n) : Number(n).toFixed(2).replace(/0$/, '')} كجم`
const stop = (ar, en) => ({ ok: false, problem: { ar, en } })

const exLabel = (name, mapping) => arabicName(name, mapping) || name
function dayLabel(day) {
  const w = dayWord(day)
  if (w.word && !w.latin) return `يوم ${[w.word, w.variant].filter(Boolean).join(' ')}`
  return String(day?.name || '').split('—')[0].trim() || 'اليوم'
}

/** The plan day a request names: by its whole name, else by the part before «—» («Push» for «Push — صدر، أكتاف»). -1 none, -2 more than one. */
export function findDay(plan, name) {
  const days = Array.isArray(plan?.weeklySchedule) ? plan.weeklySchedule : []
  const want = lc(name)
  if (!want) return -1
  for (const key of [(d) => lc(d?.name), (d) => lc(String(d?.name || '').split('—')[0])]) {
    const hits = days.map((d, i) => (key(d) === want ? i : -1)).filter(i => i >= 0)
    if (hits.length === 1) return hits[0]
    if (hits.length > 1) return -2
  }
  return -1
}

// ── «خطتي»: changes to rows ──────────────────────────────────

function planEdit(req, ctx) {
  const { plan, subs = {}, mapping = {}, repTarget } = ctx
  if (!plan || validatePlan(plan)) return stop('ما عندك خطة مفعّلة يتعدّل عليها.', 'He has no plan in the app to edit.')
  let next = plan
  const lines = []
  for (const c of req.changes) {
    const d = findDay(next, c.day)
    if (d === -2) return stop(`فيه أكثر من يوم باسم «${c.day}».`, `More than one plan day is named "${c.day}".`)
    if (d < 0) return stop(`خطتك ما فيها يوم باسم «${c.day}».`, `The plan has no day named "${c.day}".`)
    const day = next.weeklySchedule[d]
    const dl = dayLabel(day)
    const j = findPlanRow(next, d, { name: c.exercise, subs })
    if (c.op === 'add') {
      if (j >= 0) return stop(`«${exLabel(c.exercise, mapping)}» موجود في ${dl} من قبل.`, `"${c.exercise}" is already on that day.`)
      const added = addRow(next, d, { name: c.exercise, muscle: c.muscle, sets: c.sets ?? 3 }, { repTarget })
      if (!added) return stop(`«${c.exercise}» مو من تمارين مران وما انعرفت عضلته.`, `"${c.exercise}" is not in Meran's catalogue; give its muscle (one of ${Object.keys(MUSCLE_GROUPS).join(', ')}).`)
      next = added
      lines.push({ text: `${dl}: يضيف «${exLabel(c.exercise, mapping)}»`, sub: `${c.sets ?? 3} مجموعات` })
      continue
    }
    if (j < 0) return stop(`${dl} ما فيه «${exLabel(c.exercise, mapping)}».`, `"${c.exercise}" is not on the day "${c.day}".`)
    const row = day.exercises[j]
    const shown = exLabel(substitutedName(row.name, subs, EXERCISE_ALTERNATIVES), mapping)
    const turns = rotationOf(row)
    let out = null
    if (c.op === 'set_sets') {
      const before = Number(row.sets) || 3
      out = setRowSets(next, d, j, c.sets)
      lines.push({ text: `${dl}: «${shown}»`, sub: `المجموعات ${before} ← ${c.sets}`, same: before === c.sets })
    } else if (c.op === 'set_reps') {
      const before = effectiveRow(next, d, j, { subs, repTarget })?.reps
      out = setRowReps(next, d, j, [c.reps_min, c.reps_max])
      lines.push({ text: `${dl}: «${shown}»`, sub: `العدّات ${before ? `${before.base}–${before.top}` : '—'} ← ${c.reps_min}–${c.reps_max}` })
    } else if (c.op === 'set_rest') {
      const before = Number(row.restSeconds) > 0 ? Math.round(Number(row.restSeconds)) : DEFAULT_REST
      out = setRowRest(next, d, j, c.rest_seconds)
      lines.push({ text: `${dl}: «${shown}»`, sub: `الراحة ${before} ث ← ${c.rest_seconds} ث`, same: before === c.rest_seconds })
    } else if (c.op === 'move') {
      const at = Math.min(day.exercises.length, c.position) - 1
      const cut = at === j ? null : removeRow(next, d, j)
      out = at === j ? next : cut && insertRow(cut.plan, d, at, cut.row)
      lines.push({ text: `${dl}: «${shown}»`, sub: `ينتقل من المكان ${j + 1} للمكان ${at + 1}`, same: at === j })
    } else {
      // Swapping or removing one name of a row that takes turns («بالتناوب») is a choice between names, made in «خطتي».
      if (turns) return stop(`«${shown}» بالتناوب مع تمرين ثاني؛ بدّله أو شيله من «خطتي».`, `"${c.exercise}" takes turns with another exercise on that day; that row can only be swapped or removed by the user in the app.`)
      if (c.op === 'swap') {
        if (findPlanRow(next, d, { name: c.to, subs }) >= 0) return stop(`«${exLabel(c.to, mapping)}» موجود في ${dl} من قبل.`, `"${c.to}" is already on that day.`)
        out = swapRow(next, d, j, c.to)
        lines.push({ text: `${dl}: يبدّل «${shown}»`, sub: `بـ«${exLabel(c.to, mapping)}»` })
      } else {
        const cut = removeRow(next, d, j)
        if (!cut) return stop(`«${shown}» آخر تمرين في ${dl}، واليوم ما يبقى فاضي.`, `"${c.exercise}" is the only exercise on that day; a day cannot be left empty.`)
        out = cut.plan
        lines.push({ text: `${dl}: يشيل «${shown}»` })
      }
    }
    if (!out) return stop(`ما انطبق التعديل على «${shown}».`, `The change to "${c.exercise}" could not be applied.`)
    next = out
  }
  if (validatePlan(next)) return stop('التعديل يطلّع خطة ما تنفتح.', 'The result would not be a valid plan.')
  if (JSON.stringify(next) === JSON.stringify(plan)) return stop('خطتك على هالشكل من قبل، ما فيه شي يتغيّر.', 'The plan is already as asked; nothing to change.')
  return { ok: true, title: 'تعديل على خطتك', lines, warnings: [], effects: { plan: { next, mode: 'edit' } } }
}

// ── A whole new plan ──────────────────────────────────────────

function newPlan(req, ctx) {
  const { plan, mapping = {}, repTarget, config = {}, today, streak = 0 } = ctx
  const stamp = String(today || '').replace(/-/g, '')
  let next = {
    planId: `assistant_${stamp}`,
    planName: req.plan.name || 'خطة من المساعد',
    source: 'assistant',
    durationWeeks: Number(plan?.durationWeeks) > 0 ? plan.durationWeeks : 8,
    startDate: today,
    weeklySchedule: req.plan.days.map(d => ({ name: d.name, exercises: [] })),
  }
  const lines = []
  for (let d = 0; d < req.plan.days.length; d++) {
    const parts = []
    for (const x of req.plan.days[d].exercises) {
      const added = addRow(next, d, { name: x.name, muscle: x.muscle, sets: x.sets }, { repTarget })
      if (!added) return stop(`«${x.name}» مو من تمارين مران وما انعرفت عضلته.`, `"${x.name}" is not in Meran's catalogue; give its muscle (one of ${Object.keys(MUSCLE_GROUPS).join(', ')}).`)
      next = added
      const j = next.weeklySchedule[d].exercises.length - 1
      if (x.reps_min != null) next = setRowReps(next, d, j, [x.reps_min, x.reps_max]) || next
      if (x.rest_seconds != null) next = setRowRest(next, d, j, x.rest_seconds) || next
      const r = effectiveRow(next, d, j, { repTarget })
      parts.push(`${exLabel(x.name, mapping)} ${r.sets}×${r.reps.base}–${r.reps.top}`)
    }
    lines.push({ text: req.plan.days[d].name, sub: parts.join(' · ') })
  }
  if (validatePlan(next)) return stop('الخطة المقترحة ما تنفتح في مران.', 'The proposed plan is not one the app can open.')
  // The app's own rule (App.commitPlan): his first plan is a setup; after
  // that a new plan is a switch — one free every thirty days, and one
  // inside the window ends the streak.
  const first = !plan
  const wait = first ? 0 : changeCooldownLeft(config, today)
  const breakStreak = wait > 0
  const warnings = ['تبدأ من يومها الأول، وخطتك الحالية تنحفظ («رجّع خطتك القديمة» في الباني).']
  if (breakStreak) warnings.unshift(`تبديل الخطة الحين يكسر الستريك${streak > 0 ? ` (${streak} يوم)` : ''} ويبدأ من الصفر. التغيير المجاني بعد ${wait} يوم.`)
  else if (!first) warnings.unshift('يستخدم تغييرك المجاني (واحد كل 30 يوم). ستريكك محفوظ.')
  return {
    ok: true, title: `خطة جديدة: ${next.planName}`, lines, warnings, costly: breakStreak,
    effects: { plan: { next, mode: 'new', breakStreak } },
  }
}

// ── Today's weights ───────────────────────────────────────────

const matches = (want, ex, mapping) => {
  const keys = new Set(keysOf(want, mapping))
  return [ex?.name, ex?.originalName].some(n => n && keysOf(n, mapping).some(k => keys.has(k)))
}
const str = (n) => String(Number(n) % 1 === 0 ? Number(n) : Number(n))

/** A session's exercises with an approved «أوزان اليوم» written on the sets not done yet. Returns { exercises, hit } — `hit` the names it found. */
export function applyPrep(exercises, items, { mapping = {} } = {}) {
  const hit = []
  const out = (exercises || []).map((ex) => {
    const it = (items || []).find(x => matches(x.name, ex, mapping))
    if (!it) return ex
    hit.push(it.name)
    return {
      ...ex,
      sets: (ex.sets || []).map(s => (s.done ? s : {
        ...s,
        ...(it.weight != null ? { weight: str(it.weight) } : null),
        ...(it.reps != null ? { reps: str(it.reps) } : null),
      })),
    }
  })
  return { exercises: out, hit }
}

function todayWeights(req, ctx) {
  const { active, plan, planIndex = 0, sessions = [], subs = {}, mapping = {}, today, status, deload, suggest } = ctx
  if (req.date !== today) return stop('هالطلب كان ليوم ثاني.', `That request was for ${req.date}; Meran's day is now ${today}.`)
  // The exercises it is for: the session running now, else the plan day today's session would start.
  let target = null
  let running = false
  if (active && Array.isArray(active.exercises) && active.exercises.length) { target = active.exercises; running = true }
  else {
    if (status === DAY_STATUS.COMPLETED) return stop('تمرين اليوم خلص.', 'Today\'s workout is already done.')
    const n = plan?.weeklySchedule?.length || 0
    if (n) {
      const d = ((Math.round(planIndex) % n) + n) % n
      const day = resolveDay(plan, d, sessions, { mapping })
      target = (day?.exercises || []).map(ex => {
        const name = substitutedName(ex.name, subs, EXERCISE_ALTERNATIVES)
        return name === ex.name ? ex : { ...ex, name, originalName: ex.name }
      })
    }
  }
  if (!target || !target.length) return stop('ما فيه حصة اليوم تنحط عليها الأوزان.', 'There is no session today to set weights on.')
  const lines = []
  const kept = []
  const missed = []
  for (const it of req.exercises) {
    const ex = target.find(x => matches(it.name, x, mapping))
    if (!ex) { missed.push(it.name); continue }
    const left = running ? (ex.sets || []).filter(s => !s.done).length : null
    if (running && !left) { missed.push(it.name); continue }
    kept.push(it)
    const asked = [it.weight != null ? kg(it.weight) : null, it.reps != null ? `${it.reps} عدّة` : null].filter(Boolean).join(' × ')
    const mine = suggest ? Number(suggest(ex.name)) : NaN
    const subParts = [asked]
    if (it.weight != null && mine > 0 && mine !== it.weight) subParts.push(`مران حاط ${kg(mine)}`)
    if (running) subParts.push(left === 1 ? 'مجموعة باقية' : `${left} مجموعات باقية`)
    lines.push({ text: `«${exLabel(ex.name, mapping)}»`, sub: subParts.join(' · ') })
  }
  if (!kept.length) return stop('ولا تمرين من اللي طلبها في حصة اليوم (أو خلصت مجموعاتها).', `None of those exercises is in today's session with sets left: ${missed.join(', ')}.`)
  const warnings = []
  if (deload?.active && kept.some(x => x.weight != null)) warnings.push(`أنت في ديلود (أخف بـ${deload.pct}٪): مران يحط أوزانك أخف، وهالأوزان تتجاوزه.`)
  if (missed.length) warnings.push(`ما تنطبق على: ${missed.map(n => `«${exLabel(n, mapping)}»`).join('، ')} (مو في حصة اليوم أو خلصت).`)
  if (!running) warnings.push('تنحط على مجموعاتك لما تبدأ تمرين اليوم.')
  return {
    ok: true, title: 'أوزان حصة اليوم', lines, warnings, costly: !!deload?.active && kept.some(x => x.weight != null),
    partial: missed.length ? `Applied to ${kept.length} of ${req.exercises.length} exercises; not in today's session (or already done): ${missed.join(', ')}.` : null,
    effects: { today: { running, items: kept, date: today } },
  }
}

// ── Settings ──────────────────────────────────────────────────

function settings(req, ctx) {
  const { plan, planIndex = 0, config = {}, repTarget, today, deload, streak = 0, active } = ctx
  const lines = []
  const warnings = []
  const fx = {}
  let costly = false
  if (req.rep_target) {
    const now = repTargetOf(repTarget || DEFAULT_REP_TARGET)
    const { min, max } = req.rep_target
    if (now.base === min && now.top === max) lines.push({ text: 'العدّات العامة', sub: `${min}–${max} (زي ما هي)`, same: true })
    else {
      const preset = REP_TARGETS.find(t => t.base === min && t.top === max)
      fx.repTarget = preset ? { id: preset.id, base: preset.base, top: preset.top } : { id: 'custom', base: min, top: max }
      lines.push({ text: 'العدّات العامة', sub: `${now.base}–${now.top} ← ${min}–${max}` })
      warnings.push('تمشي على كل تمرين ما حددت له عدّات بنفسك.')
    }
  }
  if (req.days_per_week) {
    const now = config.daysPerWeek
    if (now === req.days_per_week) lines.push({ text: 'أيام التمرين بالأسبوع', sub: `${now} (زي ما هي)`, same: true })
    else {
      const wait = changeCooldownLeft(config, today)
      fx.frequency = { daysPerWeek: req.days_per_week, breakStreak: wait > 0 }
      lines.push({ text: 'أيام التمرين بالأسبوع', sub: `${now === 'custom' ? 'مخصّص' : now ?? '—'} ← ${req.days_per_week}` })
      if (wait > 0) { costly = true; warnings.push(`هذا التغيير يكسر الستريك${streak > 0 ? ` (${streak} يوم)` : ''} ويبدأ من الصفر. التغيير المجاني بعد ${wait} يوم.`) }
      else warnings.push('يستخدم تغييرك المجاني (واحد كل 30 يوم). ستريكك محفوظ.')
    }
  }
  if (req.deload) {
    if (req.deload.action === 'start') {
      if (deload?.active) return stop('فيه ديلود شغّال من قبل.', 'A deload is already running.')
      fx.deloadStart = { days: req.deload.days, pct: req.deload.percent }
      lines.push({ text: 'يبدأ ديلود', sub: `${req.deload.days} أيام · أوزانك أخف بـ${req.deload.percent}٪` })
      if (active) warnings.push('الحصة الشغّالة الحين تبقى بأوزانها؛ الديلود يبدأ من الحصة الجاية.')
    } else {
      if (!deload?.active) return stop('ما فيه ديلود شغّال ينتهي.', 'No deload is running.')
      fx.deloadEnd = true
      lines.push({ text: 'ينهي الديلود', sub: 'ترجع أوزانك تدريجياً' })
    }
  }
  if (req.skip_day) {
    const n = plan?.weeklySchedule?.length || 0
    if (!n) return stop('ما عندك خطة يتخطى منها يوم.', 'He has no plan in the app.')
    const at = ((Math.round(planIndex) % n) + n) % n
    const cur = plan.weeklySchedule[at], nxt = plan.weeklySchedule[(at + 1) % n]
    fx.skip = true
    lines.push({ text: `يتخطى ${dayLabel(cur)}`, sub: `الخطة تنتقل إلى ${dayLabel(nxt)}` })
    warnings.push('التخطي ينقل الخطة بس: الستريك يبقى يبي تمرين اليوم.')
  }
  if (!Object.keys(fx).length) return stop('إعداداتك على هالشكل من قبل، ما فيه شي يتغيّر.', 'His settings are already as asked; nothing to change.')
  return { ok: true, title: 'تغيير في إعداداتك', lines, warnings, costly, effects: { settings: fx } }
}

/**
 * What a request would do, right now.
 * @param {object} raw  the request's data as the server gave it
 * @param {object} ctx  the app as it stands: plan, planIndex, sessions, active, subs, mapping, repTarget,
 *                      config (hf_recovery), today, status (today's, recovery.js), deload, streak, suggest(name)
 * @returns {{ ok: boolean, kind?: string, note?: string|null, title?: string, lines?: object[], warnings?: string[],
 *             costly?: boolean, partial?: string|null, effects?: object, problem?: { ar: string, en: string } }}
 */
export function reviewRequest(raw, ctx = {}) {
  const req = cleanRequest(raw)
  if (!req) return { ...stop('طلب مو مفهوم.', 'Not a request the app understands.'), kind: null, note: null, title: 'طلب من المساعد', lines: [], warnings: [] }
  let out
  try {
    out = req.kind === 'plan_edit' ? planEdit(req, ctx)
      : req.kind === 'new_plan' ? newPlan(req, ctx)
        : req.kind === 'today_weights' ? todayWeights(req, ctx)
          : settings(req, ctx)
  } catch {
    out = stop('ما قدر التطبيق يحسب هالطلب.', 'The app could not work this request out.')
  }
  const titles = { plan_edit: 'تعديل على خطتك', new_plan: 'خطة جديدة', today_weights: 'أوزان حصة اليوم', settings: 'تغيير في إعداداتك' }
  return { kind: req.kind, note: req.note || null, title: titles[req.kind], lines: [], warnings: [], costly: false, partial: null, ...out }
}

/** One line for a list: what kind of request, and how much is in it. */
export function requestLabel(raw) {
  const r = cleanRequest(raw)
  if (!r) return 'طلب'
  if (r.kind === 'plan_edit') return r.changes.length === 1 ? 'تعديل على خطتك' : `${r.changes.length} تعديلات على خطتك`
  if (r.kind === 'new_plan') return `خطة جديدة${r.plan.name ? `: ${r.plan.name}` : ''}`
  if (r.kind === 'today_weights') return 'أوزان حصة اليوم'
  return 'تغيير في إعداداتك'
}

// ── «المساعد يطلب»: a change the assistant asked for, waiting for his word ──
//
// Hamza (29 Dec): the assistant may ask to change his plan, the weights of
// today's session and his settings — «كله بموافقتي». This is where he is
// asked. A request the phone fetched (src/assistantLink/link.js) comes up
// as a sheet over whatever he is on, once; it says who asks, the
// assistant's own note (as its words, nothing more), and — worked out by
// the app from how things stand right now (requests.js) — exactly what
// would change, before → after, and what it would cost him.
//
//   «وافق»   the app applies it through its own handlers (App.jsx) and
//            the assistant is told it was applied
//   «ارفض»   nothing changes; the assistant is told he refused
//   «بعدين»  it keeps waiting (Settings › الخصوصية › ربط المساعد)
//   a request that cannot be applied as asked says why, and can be sent
//   back («رجّعه للمساعد») so the assistant learns the reason
//
// Loaded only in a build with the link on, and only with the link's
// runtime — a build without it carries none of this.

import { useState, useSyncExternalStore } from 'react'
import { Sheet, Button, Banner } from '../kit/index.jsx'
import { Warning, Info } from '../kit/icons.js'
import {
  subscribe, getVersion, pendingRequests, laterIds, getOpenRequest, laterRequest, settleRequest, keepPrep,
} from '../../assistantLink/link.js'
import { reviewRequest, applyPrep } from '../../assistantLink/requests.js'
import './requests.css'

/**
 * @param {object} p
 * @param {object} p.ctx      the app as it stands (requests.js reviewRequest)
 * @param {boolean} p.busy    another announcement holds the screen: wait
 * @param {(effects: object) => { ok: boolean, reason?: string }} p.onApply  App applies it
 */
export default function AssistantRequests({ ctx, busy = false, onApply }) {
  useSyncExternalStore(subscribe, getVersion)
  const [working, setWorking] = useState(false)
  const pending = pendingRequests()
  const later = laterIds()
  const asked = getOpenRequest()
  // The one he opened from the link page; else, when nothing else holds the screen, the oldest he has not put off.
  const req = pending.find(r => r.id === asked) || (busy ? null : pending.find(r => !later.includes(r.id))) || null
  if (!req) return null
  const review = reviewRequest(req.data, ctx)
  const who = req.from || 'المساعد'

  const approve = async () => {
    if (working) return
    setWorking(true)
    // Worked out again at this very moment: what is applied is what is on the sheet, or nothing.
    const now = reviewRequest(req.data, ctx)
    let out = { ok: false, reason: now.problem?.en || 'The app could not apply it.' }
    if (now.ok) {
      const fx = { ...now.effects }
      if (fx.today) {
        if (fx.today.running) fx.today = { ...fx.today, patch: (exercises) => applyPrep(exercises, fx.today.items, { mapping: ctx.mapping }).exercises }
        else keepPrep(fx.today.date, fx.today.items)
      }
      try { out = onApply(fx) || { ok: false } } catch { out = { ok: false } }
      if (!out.ok && !out.reason) out.reason = 'The app could not apply it.'
    }
    await settleRequest(req.id, out.ok ? 'applied' : 'failed', out.ok ? now.partial : out.reason)
    setWorking(false)
  }
  const refuse = async () => { if (working) return; setWorking(true); await settleRequest(req.id, 'rejected'); setWorking(false) }
  const sendBack = async () => { if (working) return; setWorking(true); await settleRequest(req.id, 'failed', review.problem?.en || 'It could not be applied as asked.'); setWorking(false) }
  const putOff = () => laterRequest(req.id)

  return (
    <Sheet open onClose={putOff} title={`${who} يطلب`}
      footer={(
        <div className="k-confirm-actions" data-testid="ar-actions">
          {review.ok ? (
            <>
              <Button variant={review.costly ? 'destructive-fill' : 'primary'} size="lg" full disabled={working} onClick={approve} data-testid="ar-approve">وافق</Button>
              <Button variant="secondary" size="lg" full disabled={working} onClick={refuse} data-testid="ar-reject">ارفض</Button>
            </>
          ) : (
            <>
              <Button variant="primary" size="lg" full disabled={working} onClick={sendBack} data-testid="ar-return">رجّعه للمساعد</Button>
              <Button variant="secondary" size="lg" full disabled={working} onClick={refuse} data-testid="ar-reject">ارفض</Button>
            </>
          )}
          <Button variant="plain" size="lg" full disabled={working} onClick={putOff} data-testid="ar-later">بعدين</Button>
        </div>
      )}>
      <div className="ar" data-testid="ar-request" data-kind={review.kind || ''} data-ok={review.ok ? '1' : '0'}>
        <p className="ar-kind">{review.title}</p>
        {review.note && (
          <figure className="ar-note">
            <figcaption>رسالة {who}</figcaption>
            <blockquote dir="auto">{review.note}</blockquote>
          </figure>
        )}
        {/* What it costs him comes before the details, where he reads it without scrolling. */}
        {review.ok && review.costly && review.warnings[0] && (
          <div data-testid="ar-cost"><Banner tone="danger" icon={Warning} className="ar-banner">{review.warnings[0]}</Banner></div>
        )}
        {review.lines.length > 0 && (
          <ul className="ar-lines">
            {review.lines.map((l, i) => (
              <li key={i} className={l.same ? 'ar-same' : undefined}>
                <b dir="auto">{l.text}</b>
                {l.sub && <span dir="auto">{l.sub}</span>}
              </li>
            ))}
          </ul>
        )}
        {!review.ok && (
          <Banner tone="danger" icon={Warning} title="ما ينطبق زي ما هو" className="ar-banner">{review.problem?.ar}</Banner>
        )}
        {review.ok && review.warnings.slice(review.costly ? 1 : 0).map((w, i) => (
          <Banner key={i} tone="neutral" icon={Info} className="ar-banner">{w}</Banner>
        ))}
        {review.ok && <p className="ar-fine">ما يتغيّر شي إلا لو ضغطت «وافق».</p>}
      </div>
    </Sheet>
  )
}

// ── Settings › الخصوصية › ربط المساعد ─────────────────────────
// Hamza links an assistant (his «الدوت» in ChatGPT) to his log himself,
// from here and nowhere else: «حط زر ربط المساعد بعيد عن المتناول … لا
// يبدأ الربط إلا بعد تأكيدي». Two states:
//
//   not linked   what would be read (his sessions; since 22 Dec 2026 his
//                plan too; since 28 Dec that he started a workout), from
//                which session on, one button —
//                and a confirm sheet before anything leaves the phone.
//   linked       the server address and a one-time code to give the
//                assistant, what the server holds, and «إلغاء الربط».
//
// The page reads the link from src/assistantLink/link.js and changes it
// only through it. It never shows or copies the link's key.

import { useEffect, useState, useSyncExternalStore } from 'react'
import { ListGroup, ListRow, Button, ConfirmSheet, Banner, Num } from '../../components/kit/index.jsx'
import { ShieldCheck, Copy, Check, Warning, Info, WifiSlash, Trash, LockSimple, ArrowsClockwise } from '../../components/kit/icons.js'
import { CheckList, CheckRow, Ar } from './parts.jsx'
import {
  subscribe, getVersion, readLink, readRevokes, startLink, endLink, newPairCode, linkStatus, linkAvailable, syncNow,
} from '../../assistantLink/link.js'

/** «مربوط» / «مو مربوط», for the row that opens this page. */
export function useAssistantLinked() {
  useSyncExternalStore(subscribe, getVersion)
  return !!readLink()
}

const when = (t) => {
  const d = t ? new Date(t) : null
  if (!d || Number.isNaN(d.getTime())) return null
  const mins = Math.round((Date.now() - d.getTime()) / 60000)
  if (mins < 1) return 'الحين'
  if (mins < 60) return `قبل ${mins} د`
  if (mins < 24 * 60) return `قبل ${Math.round(mins / 60)} س`
  return d.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long' })
}
const spaced = (code) => String(code || '').replace(/(\d{3})(?=\d)/g, '$1 ')

const START_ERRORS = {
  not_configured: 'الربط مو مفعّل على سيرفر مران للحين.',
  offline: 'ما فيه اتصال. جرّب لما يرجع النت.',
  not_owner: 'هذا السيرفر مربوط بجوال ثاني، والربط لصاحبه بس.',
  full: 'السيرفر ممتلئ. ألغِ ربط قديم أول.',
  busy: 'محاولات كثيرة. جرّب بعد شوي.',
}

/**
 * The two pages under «الخصوصية», in one lazy chunk so a build with the
 * link switched off carries none of it.
 * @param {'privacy'|'assistant'} page
 */
export default function PrivacyPages({ page, onOpenLink, sessions }) {
  const linked = useAssistantLinked()
  if (page === 'assistant') return <AssistantLinkSection sessions={sessions} />
  return (
    <ListGroup footer="سجلك محفوظ على جوالك بس، وما يطلع منه شي إلا لو ربطت مساعد بنفسك.">
      <ListRow leading={ShieldCheck} title="ربط المساعد" chevron onClick={onOpenLink}
        trailing={linked ? 'مربوط' : 'مو مربوط'} />
    </ListGroup>
  )
}

export function AssistantLinkSection({ sessions = [] }) {
  useSyncExternalStore(subscribe, getVersion)
  const link = readLink()
  const waiting = readRevokes().length

  const [history, setHistory] = useState(false)
  const [ask, setAsk] = useState(null)          // 'start' | 'end'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [available, setAvailable] = useState(null)
  const [pair, setPair] = useState(null)        // { code, expiresAt }
  const [status, setStatus] = useState(null)
  const [copied, setCopied] = useState(false)
  const [, tick] = useState(0)

  // Is the server set up for links? Asked only while this page is open
  // (null: no answer — he may be offline, and the button says so if tried).
  useEffect(() => { let on = true; linkAvailable().then(ok => { if (on) setAvailable(ok) }); return () => { on = false } }, [])

  // What the server holds, while linked and this page is open.
  const linkId = link?.id
  useEffect(() => {
    if (!linkId) { setStatus(null); setPair(null); return undefined }
    let on = true
    const load = () => linkStatus().then(r => { if (on && r.ok) setStatus(r) })
    load()
    const t = setInterval(load, 8000)
    return () => { on = false; clearInterval(t) }
  }, [linkId, link?.lastSyncAt])

  // The code's minutes count down; it leaves the page when it runs out.
  useEffect(() => {
    if (!pair) return undefined
    const t = setInterval(() => { if (Date.now() >= pair.expiresAt) setPair(null); else tick(n => n + 1) }, 1000)
    return () => clearInterval(t)
  }, [pair])

  const begin = async () => {
    setAsk(null); setBusy(true); setError(null)
    const r = await startLink({ history })
    setBusy(false)
    if (!r.ok) setError(START_ERRORS[r.error] || 'ما ضبط الربط. جرّب مرة ثانية.')
  }
  const end = async () => {
    setAsk(null); setBusy(true); setError(null)
    await endLink()
    setBusy(false)
  }
  const showCode = async () => {
    setBusy(true); setError(null)
    const r = await newPairCode()
    setBusy(false)
    if (r.ok) setPair({ code: r.code, expiresAt: r.expiresAt })
    else setError(r.error === 'offline' ? START_ERRORS.offline : 'ما طلع الرمز. جرّب مرة ثانية.')
  }
  const copyUrl = async () => {
    try { await navigator.clipboard.writeText(link.mcpUrl); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* no clipboard: the address is on screen */ }
  }

  // ── Not linked ──
  if (!link) {
    return (
      <>
        {waiting > 0 && (
          <Banner tone="neutral" icon={WifiSlash} title="انلغى الربط من جوالك" className="st-notice">
            السيرفر يتبلّغ ويحذف نسخته أول ما يرجع النت.
          </Banner>
        )}
        {error && <Banner tone="danger" icon={Warning} title={error} className="st-notice" />}

        <p className="st-lede">
          يخلّي مساعدك (مثل الدوت في ChatGPT) يقرأ حصصك المحفوظة وخطتك بنفسه. قراءة بس: ما يعدّل ولا يحذف.
        </p>

        <ListGroup header="وش يقرأ" footer="ولا شي غيرها: لا اسمك ولا قياساتك ولا صورك ولا ملاحظاتك.">
          <ListRow leading={ShieldCheck} title="تاريخ الحصة" />
          <ListRow leading={ShieldCheck} title="أسماء التمارين" />
          <ListRow leading={ShieldCheck} title="الأوزان ووحداتها" />
          <ListRow leading={ShieldCheck} title="الجولات والعدّات" />
          <ListRow leading={ShieldCheck} title="خطتك" subtitle="تمرين اليوم أو راحة، والجدول الجاي، وتمارينه بمجموعاتها وعدّاتها" />
          <ListRow leading={ShieldCheck} title="بداية تمرينك" subtitle="لما تضغط «ابدأ التمرين»: إنك بدأت ومتى، وتمارين الحصة، ولما تخلص" />
        </ListGroup>

        <CheckList header="من أي حصة؟">
          <CheckRow title="الحصص الجديدة بس" subtitle="من تمرين اليوم وطالع" checked={!history} onClick={() => setHistory(false)} />
          <CheckRow title="مع سجلي القديم كله" subtitle={<Ar>{`${sessions.length} حصة محفوظة`}</Ar>} checked={history} onClick={() => setHistory(true)} />
        </CheckList>

        {available === false && (
          <Banner tone="neutral" icon={Info} title="الربط مو مفعّل للحين" className="st-notice">
            سيرفر مران الخاص ما انجهّز. ما يطلع من جوالك شي.
          </Banner>
        )}

        <Button variant="primary" size="lg" full disabled={busy || available === false} onClick={() => setAsk('start')} className="al-go" data-testid="al-start">
          اربط المساعد
        </Button>

        <ConfirmSheet open={ask === 'start'} onClose={() => setAsk(null)}
          title="تبدأ الربط؟"
          message={history
            ? 'نسخة من كل حصصك (التاريخ، التمارين، الأوزان، الجولات والعدّات) ومن خطتك (تمرين اليوم والجدول الجاي) تنحفظ على سيرفر مران الخاص وتتحدّث بعد كل تمرين، ومعها إنك بدأت تمرينك لما تضغط «ابدأ التمرين». تلغيها من هنا أي وقت وتنحذف.'
            : 'من اليوم، نسخة من كل حصة تحفظها (التاريخ، التمارين، الأوزان، الجولات والعدّات) ومن خطتك (تمرين اليوم والجدول الجاي) تنحفظ على سيرفر مران الخاص، ومعها إنك بدأت تمرينك لما تضغط «ابدأ التمرين». تلغيها من هنا أي وقت وتنحذف.'}
          confirmLabel="ابدأ الربط" onConfirm={begin} />
      </>
    )
  }

  // ── Linked ──
  const assistants = status?.assistants || []
  const left = pair ? Math.max(0, Math.ceil((pair.expiresAt - Date.now()) / 60000)) : 0
  const count = status?.sessions ?? link.count ?? 0

  return (
    <>
      {error && <Banner tone="danger" icon={Warning} title={error} className="st-notice" />}
      {link.lastError && (
        <Banner tone="neutral" icon={WifiSlash} title="آخر تحديث ما وصل" className="st-notice"
          action={<Button size="sm" icon={ArrowsClockwise} onClick={() => syncNow()}>جرّب</Button>}>
          يتحدّث لحاله أول ما يرجع النت.
        </Banner>
      )}

      <ListGroup header="الحالة" footer={link.since ? <Ar>{`يشارك الحصص من ${link.since} وطالع، وخطتك، وبداية تمرينك.`}</Ar> : 'يشارك سجلك كله، وخطتك، وبداية تمرينك.'}>
        <ListRow leading={ShieldCheck} title={assistants.length ? 'مربوط' : 'جاهز للربط'}
          subtitle={assistants.length ? assistants.map(a => a.name).join('، ') : 'ما انربط مساعد للحين'} />
        <ListRow title="حصص على السيرفر" trailing={<Num>{count}</Num>} />
        <ListRow title="آخر تحديث" trailing={<Ar>{when(link.lastSyncAt) || '—'}</Ar>} />
        <ListRow title="آخر قراءة للمساعد" trailing={<Ar>{when(status?.last_read_at) || 'ما قرأ للحين'}</Ar>} />
      </ListGroup>

      <ListGroup header="اربط مساعدك"
        footer={<Ar>{'من الكمبيوتر، أضف مران في ChatGPT كـ Custom MCP server بهالعنوان ونوع الدخول OAuth. تفتح لك صفحة مران: اكتب الرمز فيها. لا ترسل الرمز في الشات.'}</Ar>}>
        <ListRow title="عنوان السيرفر"
          subtitle={<span className="al-url" dir="ltr" data-testid="al-url">{link.mcpUrl}</span>}
          trailing={<Button size="sm" icon={copied ? Check : Copy} onClick={copyUrl}>{copied ? 'انتسخ' : 'نسخ'}</Button>} />
        {pair ? (
          <ListRow title="رمز الربط" subtitle={<Ar>{left > 1 ? `يخلص بعد ${left} دقايق، ويشتغل مرة وحدة` : 'يخلص بعد دقيقة'}</Ar>}
            trailing={<span className="al-code" dir="ltr" data-testid="al-code">{spaced(pair.code)}</span>} />
        ) : (
          <ListRow leading={LockSimple} title="اعرض رمز الربط" subtitle="رمز لمرة وحدة، يخلص بعد 10 دقايق"
            onClick={busy ? undefined : showCode} chevron className="st-accent" />
        )}
      </ListGroup>

      <ListGroup footer="المساعد ما يقدر يقرأ بعدها، ونسخة السيرفر تنحذف. سجلك على جوالك ما يتأثر.">
        <ListRow leading={Trash} title="إلغاء الربط" className="st-danger" onClick={busy ? undefined : () => setAsk('end')} />
      </ListGroup>

      <ConfirmSheet open={ask === 'end'} onClose={() => setAsk(null)} destructive
        title="تلغي الربط؟"
        message="المساعد يوقف عن القراءة فوراً، والنسخة اللي على السيرفر تنحذف. سجلك على جوالك يبقى زي ما هو."
        confirmLabel="ألغِ الربط" onConfirm={end} />
    </>
  )
}

// ── The consent page an assistant sends Hamza to ──────────────
//
// ChatGPT opens this page (the OAuth authorization endpoint) when he
// connects Meran. It asks for the one thing that proves the phone is
// his: the pairing code the app shows in الإعدادات › الخصوصية › ربط
// المساعد. The code is typed here, on Meran's own page — never in the
// chat and never in a link. Then «اسمح بالقراءة» or «ارفض».
//
// Plain HTML with one small script, no framework: this page is opened in
// a browser that may never have seen the app. RTL, the app's dark look.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const STYLE = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #030404; color: #F2F4F5; font-family: -apple-system, "Segoe UI", Tahoma, "Noto Sans Arabic", sans-serif; }
  body { min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; }
  main { width: 100%; max-width: 420px; display: grid; gap: 16px; }
  h1 { margin: 0; font-size: 24px; font-weight: 800; line-height: 1.3; }
  p { margin: 0; font-size: 16px; line-height: 1.7; color: #B9C0C6; }
  .card { background: #12171C; border: 1px solid #232B33; border-radius: 16px; padding: 16px; display: grid; gap: 8px; }
  .card b { color: #F2F4F5; }
  ul { margin: 0; padding: 0 18px 0 0; color: #B9C0C6; line-height: 1.9; font-size: 15px; }
  label { font-size: 14px; font-weight: 600; color: #B9C0C6; }
  input { width: 100%; min-height: 56px; border-radius: 14px; border: 1px solid #2E3842; background: #0B0F12; color: #F2F4F5;
    font: 700 26px/1 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 3px; text-align: center; direction: ltr; padding: 0 12px; }
  input:focus { outline: 2px solid #5EC32A; outline-offset: 2px; }
  button { min-height: 52px; border-radius: 14px; border: 0; font-family: inherit; font-size: 17px; font-weight: 700; cursor: pointer; padding: 0 16px; }
  .go { background: #5EC32A; color: #06210A; }
  .no { background: #1B2228; color: #F2F4F5; }
  button:disabled { opacity: .5; cursor: default; }
  .err { color: #FF7A7A; font-size: 15px; min-height: 24px; }
  .fine { font-size: 13px; color: #8A939B; }
  .pick { display: flex; align-items: center; gap: 10px; font-size: 15px; color: #F2F4F5; }
  .pick input { width: 22px; height: 22px; accent-color: #43D17A; }
`

const page = ({ title, body, nonce, script = '' }) => `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<main>${body}</main>
${script ? `<script nonce="${nonce}">${script}</script>` : ''}
</body>
</html>`

/** The request cannot be trusted enough to send anyone back: say so and stop. */
export function errorPage({ nonce, message }) {
  return page({
    nonce,
    title: 'مران — ربط المساعد',
    body: `<h1>ما قدرنا نكمل الربط</h1><p>${esc(message)}</p><p class="fine">ارجع للمساعد وجرّب الربط من جديد.</p>`,
  })
}

/** The consent form. `params` are the OAuth request's own, sent back untouched with the answer. */
export function consentPage({ nonce, clientName, params, action, wantsPropose = false }) {
  const who = clientName ? esc(clientName) : 'المساعد'
  const script = `
    const P = ${JSON.stringify(params).replace(/</g, '\\u003c')};
    const $ = (id) => document.getElementById(id);
    const code = $('code'), err = $('err'), go = $('go'), no = $('no'), propose = $('propose');
    const digits = (s) => s.replace(/[\\u0660-\\u0669]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[\\u06F0-\\u06F9]/g, (d) => d.charCodeAt(0) - 0x6F0).replace(/\\D/g, '');
    code.addEventListener('input', () => {
      const d = digits(code.value).slice(0, 9);
      code.value = d.replace(/(\\d{3})(?=\\d)/g, '$1 ');
      err.textContent = '';
    });
    async function send(decision) {
      const pair = digits(code.value);
      if (decision === 'allow' && pair.length !== 9) { err.textContent = 'اكتب الرمز كامل: 9 أرقام.'; code.focus(); return; }
      go.disabled = no.disabled = true;
      try {
        const res = await fetch(${JSON.stringify(action)}, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...P, decision, pair_code: pair, allow_propose: !!(propose && propose.checked) }),
        });
        const out = await res.json().catch(() => ({}));
        if (out.redirect) { location.assign(out.redirect); return; }
        err.textContent = out.error === 'bad_code' ? 'الرمز غلط أو انتهى وقته. اطلب رمز جديد من مران.'
          : out.error === 'throttled' ? 'محاولات كثيرة. انتظر عشر دقايق وجرّب.'
          : 'صار خطأ. جرّب مرة ثانية.';
      } catch { err.textContent = 'ما فيه اتصال. جرّب مرة ثانية.'; }
      go.disabled = no.disabled = false;
    }
    $('f').addEventListener('submit', (e) => { e.preventDefault(); send('allow'); });
    no.addEventListener('click', () => send('deny'));
  `
  return page({
    nonce,
    title: 'مران — ربط المساعد',
    script,
    body: `
      <h1>تسمح لـ${who} يقرأ سجل تمارينك وخطتك؟</h1>
      <div class="card">
        <p><b>قراءة فقط.</b> يشوف:</p>
        <ul><li>تاريخ الحصة</li><li>أسماء التمارين</li><li>الأوزان (كجم)</li><li>الجولات والعدّات</li><li>خطتك: تمرين اليوم أو راحة، والجدول الجاي، وتمارينه بمجموعاتها وعدّاتها</li><li>بداية تمرينك: إنك بدأت ومتى، وتمارين الحصة، ولما تخلص</li></ul>
        <p class="fine">ما يقدر يعدّل ولا يحذف، وتقدر تلغي الربط من مران أي وقت.</p>
      </div>${wantsPropose ? `
      <div class="card">
        <label class="pick"><input id="propose" type="checkbox" checked> <b>ويقترح تغييرات</b></label>
        <p>يطلب تعديل خطتك، أوزان حصة اليوم، وإعداداتك (العدّات، أيام الأسبوع، الديلود).</p>
        <p class="fine"><b>ما ينطبق شي إلا لما توافق عليه في مران.</b> كل طلب يطلع لك في التطبيق وتوافق أو ترفض. وما يقدر يطلب شي على سجلك المحفوظ. شيل العلامة لو تبيه يقرأ بس.</p>
      </div>` : ''}
      <form id="f" class="card" autocomplete="off">
        <label for="code">رمز الربط من مران</label>
        <input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="000 000 000" maxlength="11" aria-describedby="hint err" autofocus>
        <p class="fine" id="hint">تلقاه في مران: الإعدادات ← الخصوصية ← ربط المساعد ← «اعرض رمز الربط».</p>
        <p class="fine">اكتبه بس لو أنت اللي بدأت الربط من حسابك الحين. لو أحد أرسل لك هالصفحة، اقفلها.</p>
        <p class="err" id="err" role="alert"></p>
        <button class="go" id="go" type="submit">${wantsPropose ? 'اسمح' : 'اسمح بالقراءة'}</button>
        <button class="no" id="no" type="button">ارفض</button>
      </form>`,
  })
}

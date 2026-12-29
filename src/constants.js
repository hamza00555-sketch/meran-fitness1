import { dayKey, todayKey } from './day.js'
import { setCounts, setVolume } from './sets.js'

// ── App version and «جديد في مران» ────────────────────────────
//
// THE RULE, for every release Hamza will notice (a feature, a fix he can
// feel): bump APP_VERSION and put a new entry on top of WHATS_NEW with the
// same version, today's date and two to five items. Each item: a Phosphor
// icon by name (one of WN_ICONS in src/whatsNew.js), a short title and
// ONE plain line in Saudi Arabic — what he will see, not how it was built.
// No emoji, no «تذاكر» (they are «أيام الراحة الاختيارية» now).
// tests/whats-new.test.mjs fails if APP_VERSION and the top entry differ.
//
// After an update the app shows, once, every entry newer than the last
// version he saw (src/whatsNew.js), when nothing else is on Home — never
// on a fresh install. It stopped appearing through the redesign because
// APP_VERSION sat at 2.2 from July: nothing was ever newer than 2.2.
//
// tone: '' (ink) · 'streak' · 'rest' · 'raise' — the colour that already
// means that thing in the app, nothing else.
export const APP_VERSION = '3.19'

export const WHATS_NEW = [
  {
    version: '3.19', date: '2026-12-29',
    items: [
      { icon: 'ListChecks', title: 'مساعدك يقترح، وأنت توافق', line: 'لو سمحت له وقت الربط: يطلب تعديل خطتك أو أوزان حصة اليوم أو إعداداتك، ويطلع لك الطلب هنا.' },
      { icon: 'ShieldCheck', title: 'ما ينطبق شي بدونك', line: 'كل طلب ينتظر «وافق» منك، وما يقدر يطلب شي على سجلك المحفوظ.' },
      { icon: 'ArrowsClockwise', title: 'يحتاج ربط جديد', line: 'شيل مران من ChatGPT وأضفه من جديد، وخل «ويقترح تغييرات» معلّمة في صفحة مران.' },
    ],
  },
  {
    version: '3.18', date: '2026-12-28',
    items: [
      { icon: 'Lightning', title: 'مساعدك يعرف إنك بدأت', line: 'لو رابط مساعدك: لما تضغط «ابدأ التمرين» يوصله إنك بدأت وتمارين الحصة، ولما تخلص.' },
      { icon: 'ShieldCheck', title: 'نفس الربط، وقراءة بس', line: 'ما يحتاج تربط من جديد، والتمرين يبدأ عادي حتى بدون نت.' },
    ],
  },
  {
    version: '3.17', date: '2026-12-21',
    items: [
      { icon: 'ShieldCheck', title: 'ربط المساعد', line: 'من الإعدادات › الخصوصية: خلّ مساعدك في ChatGPT يقرأ حصصك بنفسه.' },
      { icon: 'Barbell', title: 'يقرأ بس', line: 'يشوف التاريخ والتمارين والأوزان والعدّات، وما يقدر يعدّل ولا يحذف.' },
      { icon: 'ArrowsClockwise', title: 'تلغيه متى ما بغيت', line: 'من نفس الصفحة «إلغاء الربط»، ونسخة السيرفر تنحذف فوراً.' },
    ],
  },
  {
    version: '3.16', date: '2026-11-08',
    items: [
      { icon: 'Trophy', title: 'غيّر اللي فوق في الرئيسية', line: 'من الإعدادات › أعلى الرئيسية: الستريك، أو أوزانك، أو هالشهر، أو المستوى.' },
      { icon: 'Barbell', title: 'أوزانك تتقلب', line: 'أعلى وزن بكل تمرين من خطتك، واحد ورا الثاني كل كم ثانية.' },
      { icon: 'ChartBar', title: 'هالشهر بلمحة', line: 'جلساتك قدام هدفك، والأطنان اللي شلتها، والأوزان الجديدة.' },
    ],
  },
  {
    version: '3.15', date: '2026-11-04',
    items: [
      { icon: 'Image', title: 'صورة الملخص على عضلات يومك', line: 'يوم الأرجل تطلع صورة تضيء الأرجل، ويوم السحب الظهر، ويوم الدفع الصدر والأكتاف.' },
      { icon: 'ArrowsClockwise', title: 'قصة التقرير من اليسار', line: 'التقرير الشهري يبدأ من اليسار، واضغط يمين للبطاقة اللي بعدها.' },
    ],
  },
  {
    version: '3.14', date: '2026-10-28',
    items: [
      { icon: 'ArrowsClockwise', title: 'رجوع تدريجي من الديلود', line: 'آخر يوم أو يومين من الديلود ترجع أوزانك خطوة خطوة، مو مرة وحدة.' },
      { icon: 'Barbell', title: 'مثال', line: 'الديلود المعتاد: 100 كجم تصير 60، ثم 72.5، ثم 87.5، وبعدها 100.' },
      { icon: 'ShieldCheck', title: 'لو فاتتك أيام الرجوع', line: 'أول جلسة بعد الديلود تجي أخف شوي بدل الوزن الكامل على طول.' },
    ],
  },
  {
    version: '3.13', date: '2026-10-27',
    items: [
      { icon: 'Timer', title: 'آخر مجموعة بلا راحة', line: 'بعد آخر مجموعة في آخر تمرين ما يطلع مؤقت الراحة، يسألك تنهي الجلسة.' },
      { icon: 'ListChecks', title: 'تقدر تكمّل', line: 'لو تبي تزيد شي اضغط «متابعة»، وزر «إنهاء الجلسة» يبقى تحت.' },
    ],
  },
  {
    version: '3.12', date: '2026-10-24',
    items: [
      { icon: 'Image', title: 'صورة التخفيف أكبر', line: 'الدمبل المثلّج في أسبوع التخفيف صار أكبر وأوضح.' },
      { icon: 'Palette', title: 'مرتّبة جنب الكلام', line: 'الكلام جنبها صار أضيق شوي عشان ما يزاحمها، وزر الخيارات فوقها.' },
    ],
  },
  {
    version: '3.11', date: '2026-10-23',
    items: [
      { icon: 'Moon', tone: 'rest', title: 'صورة الراحة أكبر', line: 'القمر والمخدة صاروا أكبر في يوم الراحة، وبعيد عن الكلام.' },
      { icon: 'Palette', tone: 'rest', title: 'لون الراحة بالتخفيف', line: 'في أسبوع التخفيف صار لون الراحة أزرق بدل البنفسجي.' },
    ],
  },
  {
    version: '3.10', date: '2026-10-22',
    items: [
      { icon: 'Image', title: 'صور التخفيف بالأزرق', line: 'في أسبوع التخفيف، صورة الرئيسية وصورة الملخص تطلع بالأزرق.' },
      { icon: 'Sparkle', title: 'عشر صور للملخص', line: 'صارت عشر صور، وكل يوم وحدة غير.' },
    ],
  },
  {
    version: '3.9', date: '2026-10-22',
    items: [
      { icon: 'Image', title: 'صورة بعد ما تخلص', line: 'الرئيسية تحط لك صورة استراحة بعد ما تخلص تمرين اليوم.' },
      { icon: 'Sparkle', title: 'ملخص الجلسة بصورة', line: 'ملخص الجلسة صار يبدأ بصورة، وكل يوم صورة غير.' },
    ],
  },
  {
    version: '3.8', date: '2026-10-22',
    items: [
      { icon: 'Palette', title: 'الرئيسية رجعت زي قبل', line: 'رجّعنا شكل الرئيسية اللي تعودت عليه.' },
      { icon: 'Image', title: 'صورة التخفيف داخل الشاشة', line: 'صورة أسبوع التخفيف صغرت وصارت داخل حدود الواجهة.' },
      { icon: 'Moon', tone: 'rest', title: 'أيام الراحة زي قبل', line: 'يوم راحة اختياري كل 5 أيام محسوبة، مثل ما كان.' },
      { icon: 'Flame', tone: 'streak', title: '«ليش N؟» مختصرة', line: 'كل معلومة مرة وحدة بسطر قصير: يومك، أيام الراحة، ومن متى الستريك.' },
    ],
  },
  {
    version: '3.5', date: '2026-10-19',
    items: [
      { icon: 'Repeat', title: 'تمارين بالتناوب', line: 'خلّ تمرينين يتبادلون: يوم أرجل فتح ورك، واللي بعده ضمّه. وتختار الثاني بضغطة قبل أول مجموعة.' },
      { icon: 'Sparkle', title: 'عبارات تقول شي عن يومك', line: 'سطر التحية صار عن تمرين اليوم وراحتك ووزنك، وما يتكرر.' },
      { icon: 'Bell', title: 'رجع «جديد في مران»', line: 'كل تحديث يقولك وش الجديد فيه، مرة وحدة بس.' },
    ],
  },
  {
    version: '3.4', date: '2026-10-19',
    items: [
      { icon: 'ShieldCheck', title: '«خطتي» ما عاد تعلّق', line: 'لو صار خلل تطلع لك رسالة و«جرّب مرة ثانية» بدل الشاشة السودا، وبياناتك محفوظة.' },
      { icon: 'ChartBar', title: 'التقدم ما يعلق بعد «خطتي»', line: 'صفحة التقدم كانت تغطي الشاشة وما تنزل بعد ما تفتح «خطتي». انحلّت.' },
      { icon: 'ArrowsClockwise', title: 'التحديث ما يقاطعك', line: 'النسخة الجديدة تنتظر لين تطلع من التطبيق، ما تنزل عليك وسط التمرين.' },
    ],
  },
  {
    version: '3.3', date: '2026-10-16',
    items: [
      { icon: 'ListChecks', title: '«خطتي» صارت كروت', line: 'خطتك كاملة بصور الأجهزة، وتبدّل أي تمرين من بدائل بالصور.' },
      { icon: 'ClockCounterClockwise', title: '«تسويها بالجلسة»', line: 'اللي تضيفه كل مرة يطلع تحت يومه، وتثبّته بخطتك بضغطة.' },
      { icon: 'Target', title: 'العدّات على اختيارك', line: 'إعداد التكرارات يمشي على كل تمرين، إلا اللي حددت عدّاته بنفسك.' },
      { icon: 'Trophy', tone: 'raise', title: 'كأس لكل وزن جديد', line: 'كل مجموعة بوزن أعلى من أفضل وزن لك تاخذ الكأس والاحتفال.' },
      { icon: 'YoutubeLogo', title: '«شوف الطريقة» على يوتيوب مباشرة', line: 'الفيديو يفتح في تطبيق يوتيوب على طول.' },
    ],
  },
  {
    version: '3.2', date: '2026-10-13',
    items: [
      { icon: 'Flame', tone: 'streak', title: 'أيام الراحة على الشعلة', line: 'الشعلة تمتلي لما يكون عندك يوم راحة اختياري، ويجيك إعلان كل ما كسبت واحد.' },
      { icon: 'ChartBar', title: 'تقرير الشهر صار قصة', line: 'شهرك ينعرض لك قصة، وبعدها كروت تشاركها.' },
      { icon: 'Barbell', title: 'باني الخطة', line: 'ابنِ خطتك بنفسك يوم يوم، أو خذ خطة علوي/سفلي الجاهزة.' },
    ],
  },
  {
    version: '3.1', date: '2026-10-12',
    items: [
      { icon: 'Lightning', tone: 'raise', title: 'حركة واحتفالات', line: 'الأرقام تتحرك، وكل رقم قياسي له لحظته.' },
      { icon: 'Medal', title: 'ميداليات ثلاثية الأبعاد', line: 'ميداليتك تطلع في ملخص الجلسة وتلفّها بإصبعك.' },
      { icon: 'Image', title: 'صور وفيديوهات أدق', line: 'فيديوهات الحركات انصلحت وانضافت لخطة PPL، وصور تمارين كثيرة انعدلت.' },
      { icon: 'WifiSlash', title: 'يشتغل بدون نت', line: 'التطبيق يفتح في النادي حتى لو ما فيه شبكة.' },
    ],
  },
  {
    version: '3.0', date: '2026-10-09',
    items: [
      { icon: 'Palette', title: 'شكل جديد بالكامل', line: 'أرقام كبيرة تنقرأ من على البنش. تبي القديم؟ طفّ «التصميم الجديد» من الإعدادات.' },
      { icon: 'Flame', tone: 'streak', title: 'الستريك رقم واحد', line: 'اضغط الرقم وتشوف «ليش؟»: وش انحسب ووش باقي.' },
      { icon: 'Notepad', title: 'ملخص بعد كل جلسة', line: 'المدة والمجموعات وأوزانك الجديدة مرة وحدة، بعد ما تخلّص.' },
    ],
  },
]

// ── Greetings: the line under the date on Home ────────────────
//
// One pool per situation, and src/greetings.js picks the situation that
// is most true about today before it picks a line. The old pools were
// keyed on the streak: from day 7 on, every training day drew from
// sixteen «N يوم …» lines, so Home said the same thing in sixteen ways
// and the count read «8 يوم». The streak now has one pool, used only on
// the day it lands on a milestone (7, 14, 30, 50 …); everything else
// talks about the day itself — what it trains, what is waiting in it,
// what happened yesterday, what rest needs.
//
// House voice: Saudi colloquial, short (the line has two rows at most),
// an emoji now and then, never two. The name only as «يا {name}», so a
// profile without one reads «يا بطل».
//
// Placeholders, filled by src/greetings.js (a line whose value is
// missing today is simply not drawn):
//   {name}       the person's name, always as «يا {name}»
//   {day}        the plan day as one word: دفع / سحب / أرجل / علوي …
//   {muscles}    what the day trains: «صدر، أكتاف، ترايسبس»
//   {tomorrow}   tomorrow's plan day, only when tomorrow is a workout day
//   {exercise}   an exercise's Arabic name
//   {weight}     kilos («62.5»); {kg} kilos still to go on a lift goal
//   {when}       «أمس» / «قبل يومين» / «قبل 3 أيام»
//   {month}      a month's name; {level} a level number; {pct} a percent
//   {n:day} {n:session} {n:set}   a count with its noun, counted the
//                Arabic way (يوم واحد، يومين، 3 أيام، 11 يوم)
//   {+restTomorrow}   prints nothing; the line needs tomorrow to be rest
//
// Never on Home: tickets, balances, «اختياري» — the rest-day bank lives
// in «ليش N؟» (tests/greetings.test.mjs fails if one comes back).
export const GREETINGS = {
  // No session ever saved.
  fresh: [
    'يا هلا يا {name} 👋 أول جلسة تنكتب اليوم',
    'ابدأ بأوزان مريحة، أول أسبوع للحركة الصح',
    'البداية أصعب جزء، وأنت قطعته يوم فتحت التطبيق',
    'سجّل أول جلسة، وكل رقم بعدها بيبني عليها',
    'لا تستعجل الثقيل، أول شهر للأساس',
    'أول خطوة اليوم، والباقي يجي بالتدريج',
    'حيّاك يا {name}، خلّ أول جلسة خفيفة ونظيفة',
    'أي وزن تكتبه اليوم بيصير مرجعك بعدين 📒',
  ],

  // The streak lands on a milestone today, and today already counts.
  // The ONLY pool that talks about the streak.
  milestone: [
    '{n:day} بدون توقف، تستاهل وقفة فخر 🏅',
    'وصلت {n:day} يا {name}، والعادة صارت منك',
    '{n:day} من الالتزام، وهذا مو حظ',
    'اليوم كمّلت {n:day}، كفو والله',
    '{n:day} ورا بعض يا {name} 🎉',
    'محطة جديدة: {n:day}، والجاي أحلى',
    '{n:day} على التوالي، والعادة كل يوم تثبت أكثر',
    'مبروك {n:day} يا {name}، فخورين فيك',
    'صار لك {n:day} ماشي صح، كمّل على راحتك',
    '{n:day} بالتمام، وأنت اللي بنيت هالرقم',
  ],

  // A deload week, on a training day. {n:day} = days left in it.
  deload: [
    'أسبوع خفيف: الأوزان أقل بـ{pct}٪ وهذا المطلوب',
    'خفّف اليوم يا {name}، الجسم يجمع قوته بهدوء',
    'باقي {n:day} وينتهي الديلود، استمتع بالخفة',
    'ركّز على الحركة النظيفة، الوزن مو هدف هالأسبوع',
    'الديلود مو تراجع، هو شحن للي بعده 🔋',
    'اليوم {day} بس أخف، لا تزوّد من عندك',
    'خلّ المجموعات سهلة اليوم، ولا تقرب من الفشل',
    'نم زين هالأسبوع، النوم نص فايدة الديلود',
    'خفيف ونظيف يا {name}، والرجعة بعده أقوى',
    'المفاصل ترتاح هالأسبوع، عطها فرصتها',
  ],

  // Five days or more since the last session. {n:day} = days away.
  comeback: [
    'نوّرت يا {name} 👋 نرجع خفيف ونبني',
    'المهم إنك رجعت، والباقي يجي بالتدريج',
    'بعد {n:day} غياب، خلّ أول جلسة أخف من عادتك',
    'لا تحاول تعوّض كل شي اليوم، جلسة وحدة تكفي',
    'رجعتك أهم من أي رقم اليوم',
    'العضلة ما تنسى، كم جلسة وترجع لمستواك',
    'نزّل الأوزان شوي اليوم، وارجع لها بالتدريج',
    'صفحة جديدة يا {name}، بدون حساب للي فات',
    'أول جلسة بعد الغياب: يكفي إنك تحضر',
    '{n:day} راحة كفاية، يلا نرجع للإيقاع',
  ],

  // Trained today. Closes the day. {day} = what was trained,
  // {n:set} = sets done today. The pool every training day reaches, so
  // it is the biggest.
  done: [
    'خلصت تمرين {day}، اشرب ماي وكل بروتين زين',
    'يعطيك العافية يا {name}، شغل اليوم انكتب',
    'سجّلت {n:set} اليوم، والعضلة تبني الحين',
    'تمرين اليوم في الجيب ✅',
    'بكرة {tomorrow}، فنم بدري الليلة',
    'بكرة راحة{+restTomorrow}، واستاهلتها بشغل اليوم',
    'وجبة فيها بروتين خلال ساعتين، وخلصنا',
    'كفو يا {name}، تمرين {day} خلص على أصوله',
    'العضلة تتعب بالجيم وتكبر بالنوم 😴',
    'جلستك انحفظت، الحين دور الأكل والراحة',
    'شغل اليوم بيبان بعد أسابيع، مو بكرة',
    'يوم مكتمل، لا تحمّل نفسك أكثر الليلة',
    'خلّ الجوال بعيد بدري، النوم يكمّل التمرين',
    'تعب اليوم استثمار، ونتيجته جاية',
    'تمدد خفيف عشر دقايق قبل النوم يفرق',
    'أحسنت يا {name}، كذا تنبني القوة شوي شوي',
    'ماي كثير الليلة، العضلة تحتاجه 💧',
    'إذا عضلك وجعك بكرة، مشي خفيف يفكه',
    'حلو كذا، هالالتزام هو اللي يغيّر',
    'جسمك اشتغل، الحين عطه أكل ونوم',
    'يوم {day} انتهى، والتقدّم ماشي',
    'شطبت اليوم، ريّح بالك يا {name}',
    'سويت اللي عليك اليوم، والباقي على النوم',
    'ارتاح الحين، وبكرة {tomorrow} بإذن الله',
    'اليوم {n:set} بالسجل، وهذا شغل',
    'خلصنا اليوم، والأهم إنك جيت',
  ],

  // Trained today and lifted more than ever before on something.
  doneRecord: [
    '{weight} كجم في {exercise}، رقم جديد 🏆',
    'كسرت رقمك في {exercise}، كفو يا {name}',
    '{exercise} صار {weight}، تستاهل عشا زين',
    'وزن جديد اليوم: {weight} كجم، والجاي أثقل',
    'رفعت {weight} في {exercise}، هذا تعب أسابيع',
    'رقمك الجديد {weight} كجم، نم زين وثبّته',
    'اليوم {exercise} طلع أقوى من أي مرة قبل',
    'أثقل {exercise} لين الحين: {weight} كجم',
  ],

  // A workout day he chose to rest, paid from what he had earned. Says
  // nothing about how it was paid: that is «ليش N؟»'s business.
  restTaken: [
    'اليوم ريّحت، وهذا قرار مو تقصير',
    'خذ يومك على راحتك، وبكرة {tomorrow}',
    'يوم هادي: ماي، أكل زين، ونوم بدري',
    'ريّح بالك يا {name}، الحديد ما بيطير',
    'لو تقدر، مشي خفيف اليوم يفك الجسم 🚶',
    'الجسم يشكرك على هاليوم، ورجّعه بكرة أقوى',
    'يوم بدون جيم، بس مو بدون أكل زين',
    'خلّ اليوم للنوم والأهل، وبكرة نكمل',
    'ارتاح اليوم بدون ما تحس بذنب',
    'جهّز شنطتك الليلة عشان بكرة {tomorrow}',
    'يوم راحة واحد ما يأخّرك، بالعكس يجددك',
  ],

  // Yesterday was a workout day spent resting, covered (chosen, or
  // covered on its own at 03:00). Today trains.
  afterRest: [
    'ارتحت أمس، واليوم {day} بطاقة كاملة',
    'أمس راحة، اليوم نرجع للشغل يا {name}',
    'بعد يوم راحة، أول مجموعة بتحسها أخف',
    'جسمك أخذ نفسه أمس، اليوم عطه شغل',
    'رجعنا! اليوم {day} والعضلة مرتاحة',
    'الراحة سوت شغلها، الحين دورك',
    'أمس فصلت، واليوم {day} نكمّل',
    'استغل نشاط اليوم بعد راحة أمس 💪',
  ],

  // Yesterday was a workout day missed with nothing to cover it. Kind,
  // no guilt, nothing about what it cost.
  missed: [
    'أمس ما صار، عادي، اليوم {day} ونرجع',
    'يوم فات ما يخرب شي، المهم اليوم',
    'لا تشيل هم أمس يا {name}، ركّز على اليوم',
    'كلنا يفوتنا يوم، اللي يفرق إنك ترجع بسرعة',
    'لا تعوّض أمس كله اليوم، جلسة عادية تكفي',
    'أمس كان يوم زحمة؟ اليوم {day} يكفي',
    'رجعتك اليوم أهم من غياب أمس',
    'ولا يهمك، جلسة اليوم ترجّع الإيقاع',
    'ابدأ بأول تمرين، والباقي يمشي معك',
    'فات يوم وجاء يوم، يلا {day}',
  ],

  // The plan's own rest day: what recovery actually needs.
  rest: [
    'يوم راحة: نم سبع ساعات على الأقل الليلة 😴',
    'العضلة تكبر اليوم وأنت مرتاح',
    'مشي نص ساعة يفك الشد ويسرّع الاستشفاء 🚶',
    'خلّ بروتين اليوم مثل يوم التمرين، لا تنقّصه',
    'بكرة {tomorrow}، فخلّك مرتاح اليوم',
    'ماي كثير اليوم، العضلة أغلبها ماي 💧',
    'تمدد عشر دقايق وبس، لا تقلبها تمرين',
    'راحتك اليوم جزء من الخطة، مو استراحة منها',
    'يا {name}، راحة اليوم تجيب وزن أثقل الجلسة الجاية',
    'لا تعوّض يوم الراحة بكارديو قوي، خلّه خفيف',
    'نوم بدري الليلة، وجلسة {tomorrow} بكرة أقوى',
    'لو فيك شد، دش دافي ويرتاح جسمك 🛁',
    'اليوم فرصة تجهّز أكلك للأيام الجاية',
    'جسمك يرمم نفسه اليوم، خلّه يشتغل بهدوء',
    'بيض، دجاج، لبن: بروتين اليوم ما يبي تعقيد',
    'يوم الراحة ما يأخّرك، هو اللي يبنيك',
    'ارتاح يا {name}، الجيم مكانه وبيستناك',
  ],

  // An exercise in today's plan day is ready to go up (the progression
  // engine's «raise»). {weight} = last working weight + one plate step,
  // the number the player will suggest.
  raise: [
    '{exercise} اليوم: جرّب {weight} كجم ⬆️',
    'آخر مرة {exercise} وصلت فوق، جرّب {weight}',
    'جاهز تزيد: {weight} كجم في {exercise}',
    'وصلت أعلى العدّات في {exercise}، وقت تزيد',
    'اليوم نرفع {exercise} لـ{weight} كجم، بهدوء',
    'لو حسيت زين، {exercise} على {weight} كجم',
    '{exercise} يطلب زيادة: {weight} كجم اليوم',
    'خطوة لفوق في {exercise}: {weight} كجم',
    'عدّاتك في {exercise} اكتملت، جرّب {weight}',
    '{weight} كجم في {exercise}، تقدر عليه',
  ],

  // The last session (one to three days ago) set a new best weight.
  // The exercise is not necessarily in today's day, so no line says it is.
  newWeight: [
    '{when} رفعت {weight} كجم في {exercise} 🏆',
    'رقمك الجديد في {exercise}: {weight} كجم',
    'وصلت {weight} في {exercise}، والجاي أثقل',
    'بعد رقم {when}، خلّ اليوم نظيف بدون استعجال',
    '{weight} كجم {when}، هذا اللي نبيه',
    'وزنك الجديد في {exercise} مو صدفة، كمّل',
    '{when} {exercise} على {weight}، يا سلام',
    'كسرت رقمك {when}، واليوم نبني عليه',
    'آخر رقم لك في {exercise}: {weight} كجم 💪',
    'الأوزان تمشي لفوق يا {name}، و{when} أكبر دليل',
  ],

  // Today's plan day has an exercise he swapped in («خطتي») and has
  // never done yet.
  planChange: [
    'اليوم أول مرة {exercise} بخطتك',
    'عدّلت خطتك، واليوم تجرّب {exercise}',
    '{exercise} جديد عليك، ابدأ بوزن مريح',
    'أول جلسة لـ{exercise}، الحركة قبل الوزن',
    'تبديلك صار فعلي اليوم: {exercise}',
    'جرّب {exercise} اليوم وشوف إحساسه',
    'خطتك تغيّرت، و{exercise} مكان القديم',
    'أول {exercise} لك، سجّل وزنك وابنِ عليه',
  ],

  // This month's goal (set from the month report) is close: one to
  // three sessions to go, or a lift within 5 kg of its target.
  goal: [
    'باقي لك {n:session} على هدف الشهر 🎯',
    'هدف الشهر قريب: {n:session} وتوصله',
    '{n:session} بس وتوصل هدفك يا {name}',
    'جلسة اليوم تقرّبك من هدفك، باقي {n:session}',
    'هدف الشهر بإيدك، باقي {n:session}',
    'لا توقف الحين، باقي {n:session} على هدفك',
    'قربت مرة: {n:session} وتقفل هدف الشهر',
    'هدف {month} يبيله {n:session} بس',
    'باقي {kg} كجم على هدفك في {exercise}',
    'هدفك {weight} كجم في {exercise}، وأنت قريب',
    '{exercise}: {kg} كجم وتوصل هدف الشهر',
    'هدف {exercise} قرّب، باقي {kg} كجم',
    'ناقصك {kg} كجم وتوصل {weight} في {exercise}',
    'زد {kg} كجم في {exercise} وقفلت هدفك',
  ],

  // Last month is over and its report has not been opened yet (its row
  // sits further down Home).
  report: [
    'تقرير {month} جاهز، شوف وش تغيّر 📊',
    'خلص {month}، وتقريره ينتظرك تحت',
    'تبي تعرف كيف كان {month}؟ التقرير جاهز',
    'تقرير {month} يجمع لك أرقامك كلها',
    'قبل الجلسة، طل على تقرير {month}',
    '{month} انتهى، تعال شوف حصيلته',
    'شهر كامل في صفحة: تقرير {month} جاهز',
    'تقريرك عن {month} جاهز يا {name}',
  ],

  // The next level is a session or two away.
  level: [
    'قربت من المستوى {level}، كم جلسة وتوصله',
    'المستوى {level} على بعد خطوة يا {name}',
    'شوية نقاط وتنتقل للمستوى {level} ⭐',
    'جلسة اليوم ممكن تطلعك للمستوى {level}',
    'المستوى {level} يناديك، كمّل مجموعاتك',
    'كل مجموعة اليوم تقرّبك من المستوى {level}',
    'قريب مرة من المستوى {level}، لا توقف',
    'المستوى {level} قريب، خلّها جلسة كاملة',
  ],

  // No session yet this training week (Saturday to Friday), and the week
  // is still young (Saturday to Monday).
  firstOfWeek: [
    'أول جلسة بالأسبوع، خلّها تفتح النفس',
    'بداية أسبوع يا {name}، ونبدأه بيوم {day}',
    'جلسة اليوم أول الأسبوع، والبداية القوية نص الشغل',
    'أسبوع جديد: ثبّت مواعيد الجيم من الحين',
    'نفتتح الأسبوع بتمرين {day}، يلا',
    'أول تمرين بالأسبوع دايم يحدد الإيقاع',
    'أسبوع جديد، وأوزان جديدة إن شاء الله',
    'نبدأ الأسبوع صح: اليوم {day}',
    'جلسة اليوم تفتح الأسبوع، لا تأجلها',
    'أسبوع كامل قدامك، وأول خطوة اليوم',
  ],

  // Opened between 05:00 and 09:00 on a training day.
  early: [
    'صباحك نشاط يا {name} ☀️',
    'بدري! كُل شي خفيف قبل لا تروح',
    'جيم الصبح يفتح اليوم كله',
    'الصبح الجسم بارد، طوّل الإحماء شوي',
    'صباح الخير، اليوم {day} والجيم غالباً فاضي',
    'قهوة، ماي، وبعدها {day} 💪',
    'الصبح بدري والهمة عالية، يلا',
    'اللي يتمرن الصبح يخلص يومه مرتاح',
  ],

  // Opened between 23:00 and 03:00 on a training day not yet trained
  // (the training day runs until 03:00).
  late: [
    'الوقت متأخر، جلسة قصيرة أحسن من ولا شي',
    'لسا تلحق قبل الثلاث الفجر، لو ودك 🌙',
    'متأخر؟ خذ أهم ثلاث تمارين بس',
    'إذا تعبان نم، وإذا نشيط جلسة سريعة',
    'آخر الليل والجيم فاضي، فرصة لو تقدر',
    'جيم آخر الليل؟ خفّف القهوة بعده',
    'جلسة الليل: إحماء زين، وخفّف لو تعبان',
    'اليوم ما خلص لسا، عندك لين الثلاث',
  ],

  // A Friday training day.
  friday: [
    'جمعة مباركة يا {name} 🤍',
    'جمعة وجيم، أحلى بداية للويكند',
    'بعد غدا الجمعة، استنّ ساعتين قبل الجيم',
    'جمعة مباركة، والجيم بعد العصر أروق',
    'الجمعة الجيم هادي، خذ راحتك بالأجهزة',
    'بدأ الويكند، بس التمرين ما ياخذ إجازة',
    'جمعتك حلوة يا {name}، وكمّلها بالجيم',
    'غدا الجمعة وقود لتمرين {day} 😄',
  ],

  // ── A training day, by what it trains ──
  // The day's word and muscles are already on the Today stage below, so
  // these lines add something: a cue for the muscles of the day.
  push: [
    'يوم الدفع: ثبّت لوحي الكتف ورا في كل ضغطة',
    'اليوم {muscles} — ابدأ بإحماء خفيف',
    'نزّل الوزن بهدوء، وادفعه بقوة',
    'الأكتاف تحب الإحماء، لا تدخل عليها بارد',
    'في الترايسبس افرد يدك للآخر',
    'خلّ مدى الحركة كامل، الصدر يحب المدى',
    'رجولك ثابتة بالأرض، وبعدها اضغط',
    'ازفر وأنت تدفع، وخذ نفس وأنت تنزل',
    'كوعك تحت معصمك في الضغط، يحمي كتفك',
    'يلا يا {name}، اليوم {muscles} 💪',
    'وزن تتحكم فيه أحسن من وزن يتحكم فيك',
    'خلّ الصدر يرفع مو الكتف، ركّز بالإحساس',
  ],
  pull: [
    'يوم السحب: اسحب بكوعك، مو بيدك',
    'اليوم {muscles} — افتح صدرك بالسحب',
    'وقّف ثانية في آخر كل سحبة، الظهر يحس',
    'لا تهز جسمك في التجديف، خلّ الظهر يشتغل',
    'البايسبس: لا تمرجح، الكوع ثابت جنبك',
    'نزّل الوزن على مهل، النزول نص التمرين',
    'شد قبضتك زين، المسكة القوية تفرق بالسحب',
    'كتفك لتحت وورا قبل كل سحبة',
    'سحب اليوم يا {name}، والظهر عليه الشغل',
    'الظهر العريض يجي من التجديف الصح',
    'رقبتك مرتاحة، لا ترفع كتوفك لأذانك',
    'مدى كامل في السحب أهم من وزن زيادة',
  ],
  legs: [
    'يوم الأرجل: إحماء زين، وركبك تشكرك',
    'انزل لين فخذك يوازي الأرض، لو مرونتك تسمح',
    'كعبك ثابت بالأرض طول الحركة',
    'اليوم {muscles} — ماي أكثر من العادة',
    'ركبتك تمشي مع اتجاه أصابع رجلك',
    'يوم الأرجل ما ينهرب منه يا {name} 😄',
    'ظهرك مستقيم ونظرك قدام، وانزل بهدوء',
    'خذ راحة أطول بين المجموعات الثقيلة اليوم',
    'شد بطنك قبل كل نزلة، يحمي ظهرك',
    'كُل زين قبلها بساعتين، الأرجل تاكل طاقة',
    'الأرجل القوية تشيل كل شي ثاني',
    'ادفع الأرض برجلك، ولا تفكر بالوزن',
  ],
  upper: [
    'اليوم علوي، وزّع طاقتك على كل التمارين',
    'سخّن كل عضلة قبل أول مجموعة ثقيلة عليها',
    'اليوم {muscles} — سخّن كتفك أول',
    'دفع وسحب بنفس اليوم، وكتفك يرتاح كذا',
    'جلسة العلوي طويلة شوي، خلّ معك ماي',
    'يوم العلوي يا {name}، يلا نشتغل',
    'راحة كافية بين المجموعات، لا تستعجل',
    'الحركة الكاملة أهم من الوزن اليوم',
    'الكتف مفصل حساس، دخّله بالتدريج',
    'لا تستنزف ذراعينك بدري، تحتاجها بالسحب والضغط',
  ],
  lower: [
    'اليوم سفلي، والأرجل عليها الشغل كله',
    'سخّن الورك والركبة قبل أول مجموعة',
    'اليوم {muscles} — كعبك ثابت بالأرض',
    'نزّل الوزن بتحكم، لا تطيح فيه',
    'يوم السفلي يا {name}، خذ نفس وكمّل',
    'ظهرك محايد في كل انحناءة',
    'ماي قبل وبعد، الأرجل تعرّق',
    'خذ راحتك بين المجموعات الثقيلة',
    'الأرداف تشتغل أكثر لما تدفع من الكعب',
    'الجزء السفلي هو الأساس، خلّه قوي',
  ],
  full: [
    'جسم كامل اليوم، وكل عضلة تاخذ نصيبها',
    'جلسة شاملة، وزّع جهدك على كل التمارين',
    'اليوم {muscles} — جلسة متنوعة',
    'لا تحرق نفسك بأول تمرين، الطريق طويل',
    'جلسة كاملة يا {name}، يلا',
    'ماي بين التمارين، الجلسة الشاملة تتعب',
    'خلّ الراحة قصيرة بين الخفيف، وطويلة بين الثقيل',
    'اليوم تشغّل الجسم كله، وبكرة تحس فيه',
    'ركّز بالحركات الكبيرة، هي اللي تشيل الجلسة',
    'سخّن زين، اليوم كل مفصل بيشتغل',
  ],
  // A training day with no plan, or a day the words above do not name.
  train: [
    'يلا يا {name}، الجيم يستناك',
    'اليوم يوم تمرين، خلّه يحسب',
    'الجلسة ما تحتاج تكون مثالية، تحتاج تصير',
    'ابدأ بإحماء خفيف، والباقي يمشي',
    'أحسن من آخر مرة ولو بعدّة وحدة',
    'سجّل أوزانك اليوم، الأرقام ما تكذب',
    'أول مجموعة أصعب شي، بعدها يسهل كل شي',
    'الحماس يجي بعد ما تبدأ، مو قبل',
    'ركّز على الحركة الصح، والوزن يجي',
    'اليوم {day} يا {name}، يلا',
    'جلسة تفرّغ فيها ضغط اليوم، وش أحلى؟',
    'الجوال على جنب، وعطِ الجلسة حقها',
    'الأعذار ما تحرق سعرات 😄',
    'ما يحتاج تحس بالحماس، يكفي تروح',
  ],
}

// ── Ranks ─────────────────────────────────────────────────────
export const RANKS = [
  { label: 'مبتدئ',   tier: 'E',  minLevel: 1,  color: '#9CA3AF', bg: '#9CA3AF20', img: '/assets/rank_e.webp' },
  { label: 'متوسط',   tier: 'D',  minLevel: 5,  color: '#5EC32A', bg: '#5EC32A20', img: '/assets/rank_d.webp' },
  { label: 'متقدم',   tier: 'C',  minLevel: 10, color: '#3B9DE8', bg: '#3B9DE820', img: '/assets/rank_c.webp' },
  { label: 'محترف',   tier: 'B',  minLevel: 20, color: '#A855F7', bg: '#A855F720', img: '/assets/rank_b.webp' },
  { label: 'بطل',     tier: 'A',  minLevel: 35, color: '#F97316', bg: '#F9731620', img: '/assets/rank_a.webp' },
  { label: 'أسطورة',  tier: 'S',  minLevel: 50, color: '#F59E0B', bg: '#F59E0B20', img: '/assets/rank_s.webp' },
  { label: 'خارق',    tier: 'S+', minLevel: 75, color: '#EC4899', bg: '#EC489920', img: '/assets/rank_s_plus.webp' },
]

// ── Commitment Levels (0-5 flames based on streak) ───────────
export const COMMITMENT_LEVELS = [
  { min: 0,  label: 'غير نشط',      flames: 0, color: '#4B5563', desc: 'ابدأ رحلتك اليوم!' },
  { min: 1,  label: 'مبتدئ',        flames: 1, color: '#F97316', desc: 'خطوة رائعة، استمر!' },
  { min: 3,  label: 'منتظم',        flames: 2, color: '#EAB308', desc: 'الانتظام هو المفتاح!' },
  { min: 7,  label: 'ملتزم',        flames: 3, color: '#22C55E', desc: 'أسبوع كامل، ممتاز!' },
  { min: 14, label: 'مخضرم',        flames: 4, color: '#3B9DE8', desc: 'أسبوعان متواصلان!' },
  { min: 30, label: 'أسطورة الجيم', flames: 5, color: '#5EC32A', desc: 'شهر كامل، أنت أسطورة!' },
]

// ── Goals ─────────────────────────────────────────────────────
export const GOALS = [
  { id: 'muscle',   label: 'بناء العضلات',    icon: '💪', desc: 'زيادة الكتلة العضلية والقوة',          img: '/assets/goalc_muscle.webp' },
  { id: 'fat_loss', label: 'حرق الدهون',      icon: '🔥', desc: 'تقليل نسبة الدهون وتحسين الجسم',      img: '/assets/goalc_fatloss.webp' },
  { id: 'strength', label: 'زيادة القوة',     icon: '⚔️', desc: 'رفع أوزان أثقل وتحسين الأداء',        img: '/assets/goalc_strength.webp' },
  { id: 'endurance',label: 'التحمل واللياقة', icon: '🏃', desc: 'تحسين اللياقة والقدرة على التحمل',    img: '/assets/goalc_endurance.webp' },
  { id: 'recomp',   label: 'إعادة التشكيل',   icon: '⚡', desc: 'بناء العضل وحرق الدهون معاً',         img: '/assets/goalc_recomp.webp' },
  { id: 'maintain', label: 'المحافظة',         icon: '🛡️', desc: 'الحفاظ على مستوى اللياقة الحالي',    img: '/assets/goalc_muscle.webp' },
]

// ── Gym Types ─────────────────────────────────────────────────
export const GYM_TYPES = [
  { id: 'commercial', label: 'جيم تجاري',  icon: '🏋️' },
  { id: 'home',       label: 'جيم منزلي',  icon: '🏠' },
  { id: 'outdoor',    label: 'في الهواء',  icon: '🌳' },
  { id: 'crossfit',   label: 'كروسفيت',    icon: '⚡' },
]

// ── Training Systems ──────────────────────────────────────────
export const TRAINING_SYSTEMS = [
  { id: 'ppl',        label: 'Push/Pull/Legs' },
  { id: 'upper_lower', label: 'Upper/Lower' },
  { id: 'fullbody',   label: 'Full Body' },
  { id: 'bro_split',  label: 'Bro Split' },
  { id: 'custom',     label: 'مخصص' },
]

// ── Week Days ─────────────────────────────────────────────────
export const WEEK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const WEEK_DAYS_SHORT = ['ح', 'ن', 'ث', 'أ', 'خ', 'ج', 'س']

// ── Muscle Groups ─────────────────────────────────────────────
export const MUSCLE_GROUPS = {
  Chest: {
    label: 'الصدر', emoji: '🫁', color: '#FF6B35', img: '/assets/muscle_chest.webp',
    exercises: [
      { name: 'Bench Press',         videoUrl: 'https://www.youtube.com/results?search_query=Bench+Press+proper+form+shorts', tips: ['اثبت الكتفين على المقعد طوال الحركة', 'المسكة أعرض من الكتفين قليلاً', 'نزّل البار لمنتصف الصدر وليس الحلق'] },
      { name: 'Incline Bench Press', videoUrl: 'https://www.youtube.com/results?search_query=Incline+Bench+Press+proper+form+shorts', tips: ['زاوية 30-45 درجة للاستهداف الأمثل', 'الجزء العلوي من الصدر هو المحرك', 'لا ترفع الأرداف عن المقعد'] },
      { name: 'Decline Bench Press', videoUrl: 'https://www.youtube.com/results?search_query=Decline+Bench+Press+proper+form+shorts', tips: ['يستهدف الجزء السفلي من الصدر', 'المسكة أوسع قليلاً من Bench عادي', 'لف المعصمين للأمام لحماية المفصل'] },
      { name: 'Cable Fly',           videoUrl: 'https://www.youtube.com/results?search_query=Cable+Fly+proper+form+shorts', tips: ['أبقِ المرفقين مثنيين قليلاً طوال الحركة', 'الحركة في قوس واسع كأنك تعانق شجرة', 'التوتر مستمر على الصدر في كل المدى'] },
      { name: 'Dumbbell Fly',        videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Fly+proper+form+shorts', tips: ['لا تفرد المرفقين كلياً لحماية المفصل', 'ارجع الدمبل بتحكم وببطء', 'أعلى نقطة: الدمبلان فوق الصدر مباشرة'] },
      { name: 'Push-Up',             videoUrl: 'https://www.youtube.com/results?search_query=Push-Up+proper+form+shorts', tips: ['الجسم خط مستقيم من الرأس للقدمين', 'المرفقان بزاوية 45 درجة عن الجذع', 'اضغط الصدر للأسفل حتى يلامس الأرض'] },
      { name: 'Chest Dip',           videoUrl: 'https://www.youtube.com/results?search_query=Chest+Dip+proper+form+shorts', tips: ['أمِل الجسم للأمام لاستهداف الصدر', 'المرفقان للخارج قليلاً', 'لا تنزل تحت 90 درجة في البداية'] },
      { name: 'Pec Deck',            videoUrl: 'https://www.youtube.com/results?search_query=Pec+Deck+proper+form+shorts', tips: ['اسند الظهر كاملاً على المسند', 'الحركة فقط من الصدر لا من الكوعين', 'لا تعود للخلف أكثر مما يسمح المفصل'] },
      { name: 'Landmine Press',      videoUrl: 'https://www.youtube.com/results?search_query=Landmine+Press+proper+form+shorts', tips: ['القدم المقابلة للأمام لثبات أفضل', 'اضغط للأعلى وللأمام بشكل مائل', 'يستهدف الصدر العلوي والكتف الأمامي'] },
      { name: 'Hammer Strength Machine Bench Press', videoUrl: 'https://www.youtube.com/results?search_query=Hammer+Strength+Chest+Press+proper+form+shorts', tips: ['اسند الظهر كاملاً على المسند', 'الحركة متماثلة تعمل كل جانب باستقلالية', 'ممتاز للمبتدئين لثباته وأمانه'] },
      { name: 'Machine Incline Press',               videoUrl: 'https://www.youtube.com/results?search_query=Machine+Incline+Press+proper+form+shorts', tips: ['اضبط المقعد بحيث المقبض عند مستوى الصدر العلوي', 'اسند الظهر كاملاً طوال الحركة', 'يستهدف الصدر العلوي بفعالية'] },
      { name: 'Incline Dumbbell Press', videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Incline+Bench+Press+proper+form+shorts', tips: ['زاوية 30-45 درجة للاستهداف الأمثل', 'الدمبلات تلتقي في الأعلى', 'لا ترفع الأرداف عن المقعد'] },
    ],
  },
  Back: {
    label: 'الظهر', emoji: '🗂️', color: '#3B82F6', img: '/assets/muscle_back.webp',
    exercises: [
      { name: 'Deadlift',             videoUrl: 'https://www.youtube.com/results?search_query=Deadlift+proper+form+shorts', tips: ['الظهر مستقيم طوال الحركة — لا قوس', 'البار يلصق بالجسم من البداية للنهاية', 'ابدأ بدفع الأرض بالأرجل وليس سحب الظهر'] },
      { name: 'Pull-Up',              videoUrl: 'https://www.youtube.com/results?search_query=Pull-Up+proper+form+shorts', tips: ['اسحب بالظهر لا بالذراعين', 'الكتفان للأسفل والخلف قبل بدء السحب', 'انزل بالتحكم البطيء للمدى الكامل'] },
      { name: 'Barbell Row',          videoUrl: 'https://www.youtube.com/results?search_query=Barbell+Row+proper+form+shorts', tips: ['الظهر موازٍ للأرض أو قريب منه', 'اسحب نحو السرة لا الصدر', 'اضغط لوحَي الكتف معاً في نهاية الحركة'] },
      { name: 'Seated Cable Row',            videoUrl: 'https://www.youtube.com/results?search_query=Cable+Row+proper+form+shorts', tips: ['الظهر مستقيم لا تميل للخلف', 'اسحب للسرة مع الضغط على الظهر', 'المرفقان للخلف وليس للجانبين'] },
      { name: 'Lat Pulldown',         videoUrl: 'https://www.youtube.com/results?search_query=Lat+Pulldown+proper+form+shorts', tips: ['اسحب للأسفل حتى ذقنك أو الصدر العلوي', 'الظهر مائل للخلف قليلاً', 'افتح الصدر وارفع الذقن في نهاية الحركة'] },
      { name: 'T-Bar Row',            videoUrl: 'https://www.youtube.com/results?search_query=T-Bar+Row+proper+form+shorts', tips: ['الصدر على المسند لمنع الغش', 'اسحب للأعلى مع الضغط على لوحَي الكتف', 'الظهر ثابت ومستقيم'] },
      { name: 'Face Pull',            videoUrl: 'https://www.youtube.com/results?search_query=Face+Pull+proper+form+shorts', tips: ['البكرة على مستوى الوجه أو أعلى قليلاً', 'اسحب نحو الوجه مع إبعاد المرفقين للأعلى', 'مهم جداً لصحة مفصل الكتف'] },
      { name: 'Single Arm Row',       videoUrl: 'https://www.youtube.com/results?search_query=Single+Arm+Dumbbell+Row+proper+form+shorts', tips: ['الظهر موازٍ للأرض والجذع ثابت', 'اسحب الكوع للأعلى والخلف', 'لا تدور بالجذع أثناء السحب'] },
      { name: 'Chest-Supported Row',       videoUrl: 'https://www.youtube.com/results?search_query=Chest+Supported+Row+proper+form+shorts', tips: ['الصدر ملاصق للمسند طوال الحركة', 'يمنع الغش ويعزل الظهر تماماً', 'ركز على السحب بالمرفقين للخلف'] },
      { name: 'Dumbbell Row',    videoUrl: 'https://www.youtube.com/results?search_query=Unilateral+Dumbbell+Row+proper+form+shorts', tips: ['الظهر موازٍ للأرض والجذع ثابت', 'اسحب الكوع للأعلى والخلف', 'لا تدور بالجذع أثناء السحب'] },
      { name: 'Dumbbell Farmers Carry',     videoUrl: 'https://www.youtube.com/results?search_query=Farmers+Carry+proper+form+shorts', tips: ['الظهر مستقيم والكتفان للخلف', 'الخطوات منضبطة ومتساوية', 'يقوّي القبضة والمصيدة والكور والظهر'] },
      { name: 'Straight Arm Pulldown',videoUrl: 'https://www.youtube.com/results?search_query=Straight+Arm+Pulldown+proper+form+shorts', tips: ['الذراعان مفرودتان طوال الحركة', 'الحركة من الكتف لا من الكوع', 'يعزل العضلة العريضة بشكل رائع'] },
      { name: 'Dumbbell Shrug',             videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Shrug+proper+form+shorts', tips: ['ارفع الكتفين للأذنين بشكل عمودي', 'لا تدور الكتفين — الحركة عمودية فقط', 'توقف ثانية في الأعلى للضغط على المصيدة'] },
      { name: 'Machine Pullover',           videoUrl: 'https://www.youtube.com/results?search_query=Machine+Pullover+proper+form+shorts', tips: ['أمسك المقبض فوق الرأس وابدأ الحركة من الكتف', 'يعزل العضلة العريضة بفعالية عالية', 'اسند الظهر والرأس على المسند طوال الحركة'] },
    ],
  },
  Shoulders: {
    label: 'الأكتاف', emoji: '🦾', color: '#A855F7', img: '/assets/muscle_shoulders.webp',
    exercises: [
      { name: 'Overhead Press',        videoUrl: 'https://www.youtube.com/results?search_query=Overhead+Press+proper+form+shorts', tips: ['الظهر مستقيم لا تقوس أسفل الظهر', 'ارفع البار عمودياً فوق الرأس', 'اشد البطن لحماية أسفل الظهر'] },
      { name: 'Dumbbell OHP',          videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Overhead+Press+proper+form+shorts', tips: ['ابدأ بالمرفقين على زاوية 90 درجة', 'ارفع للأعلى مبتعداً عن الأذنين', 'الدمبلان يلتقيان في الأعلى دون تصادم'] },
      { name: 'Lateral Raise',         videoUrl: 'https://www.youtube.com/results?search_query=Lateral+Raise+proper+form+shorts', tips: ['لا ترفع الأكتاف أثناء الرفع — أبقِها منخفضة', 'ارفع حتى مستوى الكتف فقط', 'المرفقان مثنيان قليلاً لحماية المفصل'] },
      { name: 'Front Raise',           videoUrl: 'https://www.youtube.com/results?search_query=Front+Raise+proper+form+shorts', tips: ['المرفقان مفرودان قليلاً لا مثنيان', 'ارفع حتى مستوى الكتف أو أعلى قليلاً', 'الإرجاع بالتحكم لا تهوي الذراع'] },
      { name: 'Rear Delt Fly',         videoUrl: 'https://www.youtube.com/results?search_query=Rear+Delt+Fly+proper+form+shorts', tips: ['أمِل للأمام من الوسط 45 درجة', 'ارفع الذراعين للجانبين محافظاً على الخم', 'ركز على الشعور بالضغط خلف الكتف'] },
      { name: 'Arnold Press',          videoUrl: 'https://www.youtube.com/results?search_query=Arnold+Press+proper+form+shorts', tips: ['يجمع بين الدوران والرفع في حركة واحدة', 'يستهدف ثلاثة رؤوس الكتف', 'الدوران في البداية مهم لتفعيل الأمامي'] },
      { name: 'Upright Row',           videoUrl: 'https://www.youtube.com/results?search_query=Upright+Row+proper+form+shorts', tips: ['الأيدي أقرب من عرض الكتفين', 'المرفقان للأعلى دائماً', 'احذر: قد يسبب ضغطاً على الكتف إذا أُسيء استخدامه'] },
      { name: 'Cable Lateral Raise',   videoUrl: 'https://www.youtube.com/results?search_query=Cable+Lateral+Raise+proper+form+shorts', tips: ['البكرة من الأسفل لتوتر مستمر', 'الجسم مائل قليلاً للجانب الآخر', 'أفضل من الدمبل للشعور بالضغط المستمر'] },
      { name: 'Machine Shoulder Press',        videoUrl: 'https://www.youtube.com/results?search_query=Machine+Shoulder+Press+proper+form+shorts', tips: ['اضبط ارتفاع المقعد بحيث المقبض عند الكتف', 'اسند الظهر كاملاً على المسند', 'مناسب للمبتدئين وللتضخيم'] },
      { name: 'Machine Lateral Raise',         videoUrl: 'https://www.youtube.com/results?search_query=Machine+Lateral+Raise+proper+form+shorts', tips: ['اضبط المقعد بحيث المرفقان عند مستوى الكتف', 'الحركة بطيئة ومتحكمة في الاتجاهين', 'يعزل الدالية الجانبية أكثر من الدمبل'] },
      { name: 'Dumbbell Shoulder Press', videoUrl: 'https://www.youtube.com/results?search_query=Seated+Dumbbell+Overhead+Press+form+shorts', tips: ['اسند الظهر على المقعد المنتصب', 'ابدأ بالمرفقين على 90 درجة', 'ارفع للأعلى دون تصادم الدمبلات'] },
      { name: 'Machine Reverse Fly',            videoUrl: 'https://www.youtube.com/results?search_query=Machine+Reverse+Fly+proper+form+shorts', tips: ['اضبط المقعد حتى المقبضان أمام الصدر', 'ابسط الذراعين للجانبين مع الضغط خلف الكتف', 'لا تستخدم الزخم — الحركة بطيئة ومتحكمة'] },
      { name: 'Reverse Fly',           videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Reverse+Fly+proper+form+shorts', tips: ['أمِل للأمام من الوسط 45 درجة', 'ارفع الذراعين للجانبين محافظاً على الخم', 'ركز على الضغط خلف الكتف'] },
    ],
  },
  Legs: {
    label: 'الأرجل', emoji: '🦵', color: '#22C55E', img: '/assets/muscle_legs.webp',
    exercises: [
      { name: 'Barbell Squat',         videoUrl: 'https://www.youtube.com/results?search_query=Barbell+Squat+proper+form+shorts', tips: ['الظهر مستقيم طوال الحركة', 'الركبتان تتجهان نحو أصابع القدم', 'انزل حتى الفخذ موازٍ للأرض على الأقل'] },
      { name: 'Leg Press',             videoUrl: 'https://www.youtube.com/results?search_query=Leg+Press+proper+form+shorts', tips: ['القدمان بعرض الكتفين على اللوحة', 'لا تقفل الركبتين كلياً في الأعلى', 'الظهر ملاصق للمسند طوال الحركة'] },
      { name: 'Romanian Deadlift',     videoUrl: 'https://www.youtube.com/results?search_query=Romanian+Deadlift+proper+form+shorts', tips: ['الظهر مستقيم — الحركة من الوركين لا الظهر', 'انزل الوركين للخلف وليس للأسفل', 'ممتاز لتمديد وتضخيم أوتار الركبة'] },
      { name: 'Leg Extension',         videoUrl: 'https://www.youtube.com/results?search_query=Leg+Extension+proper+form+shorts', tips: ['لا تضرب الوزن ولا تستخدم الزخم', 'ارفع حتى الامتداد الكامل وحافظ ثانية', 'الإرجاع بالتحكم لا تهوي السقوط'] },
      { name: 'Leg Curl',              videoUrl: 'https://www.youtube.com/results?search_query=Leg+Curl+proper+form+shorts', tips: ['الوركان ثابتان على المقعد', 'اثنِ حتى 90 درجة أو أكثر', 'الإرجاع البطيء يضاعف التأثير'] },
      { name: 'Lunge',                 videoUrl: 'https://www.youtube.com/results?search_query=Lunge+proper+form+shorts', tips: ['الركبة الأمامية لا تتعدى القدم', 'الظهر مستقيم والصدر مرفوع', 'الخطوة الطويلة تستهدف الأرداف أكثر'] },
      { name: 'Hip Thrust',            videoUrl: 'https://www.youtube.com/results?search_query=Hip+Thrust+proper+form+shorts', tips: ['الكتفان على المقعد والقدمان ثابتتان', 'ارفع الوركين حتى الامتداد الكامل', 'اضغط الأرداف بقوة في أعلى نقطة'] },
      { name: 'Standing Calf Raise',            videoUrl: 'https://www.youtube.com/results?search_query=Calf+Raise+proper+form+shorts', tips: ['اسحب على أصابع القدم بالكامل', 'الإرجاع البطيء للأسفل لمدى كامل', 'الساق مفردة أصعب وأكثر تأثيراً'] },
      { name: 'Hack Squat',            videoUrl: 'https://www.youtube.com/results?search_query=Hack+Squat+proper+form+shorts', tips: ['الظهر ملاصق للمسند', 'القدمان أمام الجسم لحماية الركبة', 'انزل بالتحكم ولا تقفز'] },
      { name: 'Bulgarian Split Squat', videoUrl: 'https://www.youtube.com/results?search_query=Bulgarian+Split+Squat+proper+form+shorts', tips: ['القدم الخلفية على مسند بارتفاع الركبة', 'الركبة الأمامية تتجه نحو الأصابع', 'حافظ على توازنك وابدأ ببطء'] },
      { name: 'Dumbbell Romanian Deadlift',videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Romanian+Deadlift+proper+form+shorts', tips: ['الظهر مستقيم — الحركة من الوركين', 'الدمبلات تنزل على طول الساقين', 'ممتاز لتمديد أوتار الركبة'] },
      { name: 'Dumbbell Lunge',            videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Lunge+proper+form+shorts', tips: ['الركبة الأمامية لا تتعدى القدم', 'الظهر مستقيم والصدر مرفوع', 'الدمبلان بجانبي الجسم للتوازن'] },
      { name: 'Seated Leg Curl',           videoUrl: 'https://www.youtube.com/results?search_query=Seated+Leg+Curl+proper+form+shorts', tips: ['اثنِ الركبة بالكامل في كل تكرار', 'الإرجاع البطيء يضاعف التأثير', 'لا تستخدم الزخم أو تتأرجح'] },
      { name: 'Smith Machine Calf Raise',  videoUrl: 'https://www.youtube.com/results?search_query=Smith+Machine+Calf+Raise+proper+form+shorts', tips: ['الكعب يتدلى للأسفل لمدى كامل', 'ارفع على أصابع القدم بالكامل', 'توقف ثانية في الأعلى للضغط على الساق'] },
      { name: 'Machine Hip Abduction',     videoUrl: 'https://www.youtube.com/results?search_query=Hip+Abduction+Machine+proper+form+shorts', tips: ['تحرك الحركة من الوركين لا من الركبتين', 'الإرجاع بالتحكم لا تترك الوزن يسقط', 'يقوّي عضلات الوركين الخارجية والأرداف'] },
      { name: 'Lying Leg Curl',            videoUrl: 'https://www.youtube.com/results?search_query=Lying+Leg+Curl+proper+form+shorts', tips: ['الوركان ملاصقان للمسند طوال الحركة', 'اثنِ حتى 90 درجة أو أكثر', 'الإرجاع البطيء للمدى الكامل'] },
      { name: 'Dumbbell Calf Raise',       videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Calf+Raise+proper+form+shorts', tips: ['ارفع على أصابع القدم بالكامل', 'الكعب ينزل للأسفل لمدى كامل', 'جرب على درجة لزيادة المدى'] },
      { name: 'Machine Hip Adduction',     videoUrl: 'https://www.youtube.com/results?search_query=Hip+Adduction+Machine+proper+form+shorts', tips: ['الحركة من الوركين لا من الركبتين', 'الإرجاع بالتحكم لا تترك الوزن يسقط', 'يستهدف عضلات الفخذ الداخلية'] },
      { name: 'Machine Glute Kickbacks',   videoUrl: 'https://www.youtube.com/results?search_query=Machine+Glute+Kickback+proper+form+shorts', tips: ['اسند الصدر على المسند وثبّت الوضعية', 'ارفع الساق للخلف مع ضغط الأرداف في الأعلى', 'الحركة من الأردف لا من أسفل الظهر'] },
    ],
  },
  Biceps: {
    label: 'البايسبس', emoji: '💪', color: '#EAB308', img: '/assets/muscle_biceps.webp',
    exercises: [
      { name: 'Barbell Curl',         videoUrl: 'https://www.youtube.com/results?search_query=Barbell+Curl+proper+form+shorts', tips: ['المرفقان ثابتان جانب الجذع', 'اثنِ حتى الأعلى واضغط على البايسبس', 'لا تتأرجح بالجذع للمساعدة'] },
      { name: 'Dumbbell Curl',        videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Curl+proper+form+shorts', tips: ['يمكن تناوبهما أو معاً حسب الهدف', 'أضف دوران المعصم في الأعلى للضغط', 'الإرجاع بالتحكم لا تسقطهما'] },
      { name: 'Hammer Curl',          videoUrl: 'https://www.youtube.com/results?search_query=Hammer+Curl+proper+form+shorts', tips: ['الإمساك محايد — الإبهام للأعلى', 'يستهدف عضلة العضد والساعد أيضاً', 'يساعد على سمك الذراع إجمالاً'] },
      { name: 'Preacher Curl',        videoUrl: 'https://www.youtube.com/results?search_query=Preacher+Curl+proper+form+shorts', tips: ['الذراع ملاصق للمسند يمنع الغش', 'لا تفرد المرفق كلياً لحماية الوتر', 'التركيز الكامل على البايسبس'] },
      { name: 'Cable Curl',           videoUrl: 'https://www.youtube.com/results?search_query=Cable+Curl+proper+form+shorts', tips: ['التوتر مستمر على البايسبس في كل المدى', 'جرب زوايا مختلفة للبكرة', 'يختلف عن الدمبل بالتوتر المستمر'] },
      { name: 'Incline Dumbbell Curl',videoUrl: 'https://www.youtube.com/results?search_query=Incline+Dumbbell+Curl+proper+form+shorts', tips: ['المقعد مائل للخلف يمدد البايسبس أكثر', 'توتر أعلى في الجزء السفلي من الحركة', 'يضرب رأس البايسبس الطويل بشكل ممتاز'] },
      { name: 'Concentration Curl',   videoUrl: 'https://www.youtube.com/results?search_query=Concentration+Curl+proper+form+shorts', tips: ['الكوع على الفخذ الداخلي ثابت تماماً', 'ركيز كامل على البايسبس بلا غش', 'اعمل بإبطاء لأقصى استشعار'] },
      { name: 'Spider Curl',          videoUrl: 'https://www.youtube.com/results?search_query=Spider+Curl+proper+form+shorts', tips: ['الجسم على مقعد مائل للأمام', 'الجاذبية تزيد التوتر في الأعلى', 'ممتاز لتطوير ذروة البايسبس'] },
      { name: 'Barbell Reverse Curl',       videoUrl: 'https://www.youtube.com/results?search_query=Barbell+Reverse+Curl+proper+form+shorts', tips: ['المسكة ظهرية — الإبهام للأسفل', 'يستهدف عضلة العضد والساعد الأمامي', 'المرفقان ثابتان جانب الجذع'] },
      { name: 'Dumbbell Concentration Curl',videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Concentration+Curl+proper+form+shorts', tips: ['الكوع على الفخذ الداخلي ثابت تماماً', 'تركيز كامل على البايسبس بلا غش', 'اعمل بإبطاء لأقصى استشعار'] },
      { name: 'Machine Preacher Curl',      videoUrl: 'https://www.youtube.com/results?search_query=Machine+Preacher+Curl+proper+form+shorts', tips: ['الذراع ملاصقة للمسند لمنع الغش تماماً', 'اثنِ حتى الأعلى واضغط البايسبس ثانية', 'لا تفرد المرفق كلياً لحماية الوتر'] },
      { name: 'Cable Hammer Curls',         videoUrl: 'https://www.youtube.com/results?search_query=Cable+Hammer+Curl+proper+form+shorts', tips: ['الحبل يحافظ على التوتر طوال الحركة', 'الإمساك محايد — الإبهام للأعلى', 'يستهدف عضلة العضد والساعد مع البايسبس'] },
    ],
  },
  Triceps: {
    label: 'الترايسبس', emoji: '🔱', color: '#F97316', img: '/assets/muscle_triceps.webp',
    exercises: [
      { name: 'Triceps Pushdown',  videoUrl: 'https://www.youtube.com/results?search_query=Triceps+Pushdown+proper+form+shorts', tips: ['المرفقان ثابتان جانب الجذع', 'اضغط للأسفل حتى الامتداد الكامل', 'الإرجاع بالتحكم لا تدع الوزن يرفعك'] },
      { name: 'Skull Crusher',     videoUrl: 'https://www.youtube.com/results?search_query=Skull+Crusher+proper+form+shorts', tips: ['المرفقان ثابتان وموجهان للأعلى', 'انزل البار خلف الرأس أو للجبهة', 'لا تسرع — خطر على الكوع إذا أُسيء'] },
      { name: 'Overhead Triceps',  videoUrl: 'https://www.youtube.com/results?search_query=Overhead+Triceps+Extension+proper+form+shorts', tips: ['المرفقان قريبان من الرأس لا بعيدان', 'امتداد كامل للأعلى في كل تكرار', 'يستهدف الرأس الطويل — أكبر جزء في الترايسبس'] },
      { name: 'Diamond Push-Up',   videoUrl: 'https://www.youtube.com/results?search_query=Diamond+Push-Up+proper+form+shorts', tips: ['الأيدي على شكل ماسة تحت الصدر', 'المرفقان للداخل أثناء النزول', 'الجسم خط مستقيم طوال الحركة'] },
      { name: 'Triceps Dip',       videoUrl: 'https://www.youtube.com/results?search_query=Triceps+Dip+proper+form+shorts', tips: ['الكوعان للخلف لا للجانبين', 'انزل حتى 90 درجة لاستهداف الترايسبس', 'ثبت الجسم رأسياً لا أمامياً'] },
      { name: 'Close-Grip Bench',  videoUrl: 'https://www.youtube.com/results?search_query=Close+Grip+Bench+Press+proper+form+shorts', tips: ['المسكة بعرض الكتف أو أضيق قليلاً', 'المرفقان للداخل أثناء النزول', 'يستهدف الترايسبس والصدر الأوسط'] },
      { name: 'Cable Kickback',    videoUrl: 'https://www.youtube.com/results?search_query=Cable+Triceps+Kickback+proper+form+shorts', tips: ['الكوع ثابت جانب الجذع', 'امتداد كامل للخلف في كل تكرار', 'الجذع موازٍ للأرض لعزل الترايسبس'] },
      { name: 'Cable Overhead Triceps Extension', videoUrl: 'https://www.youtube.com/results?search_query=Cable+Overhead+Triceps+Extension+form+shorts', tips: ['المرفقان قريبان من الرأس طوال الحركة', 'يستهدف الرأس الطويل للترايسبس', 'الحركة للخلف فوق الرأس وامتداد كامل'] },
      { name: 'Cable Triceps Kickback',            videoUrl: 'https://www.youtube.com/results?search_query=Cable+Triceps+Kickback+proper+form+shorts', tips: ['الكوع ثابت جانب الجذع', 'امتداد كامل للخلف في كل تكرار', 'الجذع موازٍ للأرض لعزل الترايسبس'] },
    ],
  },
  Core: {
    label: 'الكور', emoji: '🎯', color: '#EC4899', img: '/assets/muscle_core.webp',
    exercises: [
      { name: 'Plank',              videoUrl: 'https://www.youtube.com/results?search_query=Plank+proper+form+shorts', tips: ['الجسم خط مستقيم من الرأس للقدمين', 'لا ترفع الوركين أو تخفضهما', 'اضغط البطن بشكل إرادي طوال المدة'] },
      { name: 'Crunches',           videoUrl: 'https://www.youtube.com/results?search_query=Crunches+proper+form+shorts', tips: ['لا تشد الرقبة بيديك', 'ارفع الكتفين لا الظهر كاملاً', 'التنفس منتظم: زفير عند الرفع'] },
      { name: 'Leg Raise',          videoUrl: 'https://www.youtube.com/results?search_query=Leg+Raise+proper+form+shorts', tips: ['أسفل الظهر لاصق بالأرض', 'الإرجاع البطيء أكثر تأثيراً من السريع', 'ثنِ الركبتين لتخفيف الصعوبة'] },
      { name: 'Russian Twist',      videoUrl: 'https://www.youtube.com/results?search_query=Russian+Twist+proper+form+shorts', tips: ['ارفع القدمين لزيادة الصعوبة', 'لف الجذع وليس الكتفين فقط', 'الحركة تنبع من عضلات الخصر'] },
      { name: 'Ab Wheel',           videoUrl: 'https://www.youtube.com/results?search_query=Ab+Wheel+proper+form+shorts', tips: ['ابدأ من الركبتين قبل من الوقوف', 'الظهر مستقيم لا يقوس', 'لا تتمدد أبعد مما تستطيع العودة منه'] },
      { name: 'Cable Crunch',       videoUrl: 'https://www.youtube.com/results?search_query=Cable+Crunch+proper+form+shorts', tips: ['اثنِ من الوسط لا من الوركين', 'الوجه للأسفل والوركان ثابتة', 'الحركة قصيرة ومركزة في البطن'] },
      { name: 'Hanging Knee Raise', videoUrl: 'https://www.youtube.com/results?search_query=Hanging+Knee+Raise+proper+form+shorts', tips: ['لا تتأرجح واستخدم الزخم', 'اضغط البطن قبل بدء الرفع', 'ارفع الركبتين حتى الصدر للمدى الكامل'] },
      { name: 'Hollow Body Hold',   videoUrl: 'https://www.youtube.com/results?search_query=Hollow+Body+Hold+proper+form+shorts', tips: ['الظهر مسطح تماماً على الأرض', 'ارفع الكتفين والقدمين معاً في آنٍ واحد', 'ضغط مستمر لا يتوقف'] },
      { name: 'Cable Core Rotation', videoUrl: 'https://www.youtube.com/results?search_query=Cable+Core+Rotation+proper+form+shorts', tips: ['الحركة من الكور لا من الكتفين', 'الذراعان شبه ممدودتان طوال الحركة', 'دوران بطيء ومتحكم في الاتجاهين'] },
      { name: 'Hanging Leg Raise',   videoUrl: 'https://www.youtube.com/results?search_query=Hanging+Leg+Raise+proper+form+shorts', tips: ['لا تتأرجح واستخدم الزخم', 'ارفع الساقين مفرودتين للأفق أو أعلى', 'اضغط البطن قبل بدء الرفع'] },
      { name: 'Dumbbell Side Bend',  videoUrl: 'https://www.youtube.com/results?search_query=Dumbbell+Side+Bend+proper+form+shorts', tips: ['الميلان من الخصر لا من الكتفين', 'الجانب الآخر يمتد ببطء أثناء النزول', 'لا تدور بالجذع — الحركة جانبية فقط'] },
    ],
  },
  Cardio: {
    label: 'الكارديو', emoji: '❤️', color: '#EF4444', img: '/assets/cardio.webp',
    exercises: [
      { name: 'Treadmill Run',    videoUrl: 'https://www.youtube.com/results?search_query=Treadmill+Running+proper+form+shorts', tips: ['ابدأ بالمشي السريع للإحماء دقيقتين', 'الخطوة المتوسطة أفضل للمفاصل', 'المشي بزاوية ميل يحرق سعرات أكثر'] },
      { name: 'Rowing Machine',   videoUrl: 'https://www.youtube.com/results?search_query=Rowing+Machine+proper+form+shorts', tips: ['الترتيب: الأرجل ثم الظهر ثم الذراعين', 'لا تقوس الظهر — احذر من هذا', 'وتيرة 22-28 شوطاً في الدقيقة مثالية'] },
      { name: 'Jump Rope',        videoUrl: 'https://www.youtube.com/results?search_query=Jump+Rope+proper+form+shorts', tips: ['انط على أصابع القدمين لا الكعبين', 'ابدأ ببطء وزد الوتيرة تدريجياً', 'يحرق السعرات بشكل ممتاز في وقت قصير'] },
      { name: 'Stationary Bike',  videoUrl: 'https://www.youtube.com/results?search_query=Stationary+Bike+proper+form+shorts', tips: ['اضبط ارتفاع المقعد: الركبة شبه ممدودة في أسفل الدورة', 'الركبة الأمامية لا تتعدى القدم عند أعلى نقطة', 'مريح جداً للمفاصل مقارنة بالجري'] },
      { name: 'Stair Climber',    videoUrl: 'https://www.youtube.com/results?search_query=Stair+Climber+proper+form+shorts', tips: ['لا تعتمد على الدرابزين كثيراً', 'الخطوات بعمق للاستهداف الأمثل للأرداف', 'يستهدف الأرداف والساق والكور معاً'] },
      { name: 'Battle Ropes',     videoUrl: 'https://www.youtube.com/results?search_query=Battle+Ropes+proper+form+shorts', tips: ['الجسم في وضع التمريرة: ركبتان مثنيتان', 'حرك الحبلين معاً أو بالتناوب', 'يتطلب قوة هائلة ويرفع معدل ضربات القلب بسرعة'] },
      { name: 'Sled Push',        videoUrl: 'https://www.youtube.com/results?search_query=Sled+Push+proper+form+shorts', tips: ['أمِل الجسم للأمام بزاوية 45 درجة', 'الخطوات قصيرة وسريعة', 'يطوّر القوة الانفجارية للساق والكور'] },
    ],
  },
}

// ── Routines ──────────────────────────────────────────────────
export const ROUTINES = [
  {
    name: 'Chest Day 🫁',
    muscles: ['Chest', 'Triceps'],
    exercises: [
      { muscle: 'Chest',   name: 'Bench Press',         defaultSets: 4 },
      { muscle: 'Chest',   name: 'Incline Bench Press', defaultSets: 3 },
      { muscle: 'Chest',   name: 'Cable Fly',           defaultSets: 3 },
      { muscle: 'Chest',   name: 'Pec Deck',            defaultSets: 3 },
      { muscle: 'Triceps', name: 'Triceps Pushdown',    defaultSets: 3 },
      { muscle: 'Triceps', name: 'Skull Crusher',       defaultSets: 3 },
    ],
  },
  {
    name: 'Pull Day 🗂️',
    muscles: ['Back', 'Biceps'],
    exercises: [
      { muscle: 'Back',   name: 'Deadlift',       defaultSets: 4 },
      { muscle: 'Back',   name: 'Lat Pulldown',   defaultSets: 3 },
      { muscle: 'Back',   name: 'Barbell Row',    defaultSets: 3 },
      { muscle: 'Back',   name: 'Face Pull',      defaultSets: 3 },
      { muscle: 'Biceps', name: 'Barbell Curl',   defaultSets: 3 },
      { muscle: 'Biceps', name: 'Hammer Curl',    defaultSets: 3 },
    ],
  },
  {
    name: 'Push Day 🦾',
    muscles: ['Chest', 'Shoulders', 'Triceps'],
    exercises: [
      { muscle: 'Chest',     name: 'Bench Press',         defaultSets: 4 },
      { muscle: 'Shoulders', name: 'Overhead Press',      defaultSets: 3 },
      { muscle: 'Chest',     name: 'Incline Bench Press', defaultSets: 3 },
      { muscle: 'Shoulders', name: 'Lateral Raise',       defaultSets: 4 },
      { muscle: 'Triceps',   name: 'Triceps Pushdown',    defaultSets: 3 },
    ],
  },
  {
    name: 'Legs Day 🦵',
    muscles: ['Legs'],
    exercises: [
      { muscle: 'Legs', name: 'Barbell Squat',      defaultSets: 4 },
      { muscle: 'Legs', name: 'Romanian Deadlift',  defaultSets: 3 },
      { muscle: 'Legs', name: 'Leg Press',          defaultSets: 3 },
      { muscle: 'Legs', name: 'Leg Extension',      defaultSets: 3 },
      { muscle: 'Legs', name: 'Leg Curl',           defaultSets: 3 },
      { muscle: 'Legs', name: 'Standing Calf Raise',         defaultSets: 4 },
    ],
  },
  {
    name: 'Full Body ⚡',
    muscles: ['Chest', 'Back', 'Legs', 'Shoulders'],
    exercises: [
      { muscle: 'Chest',     name: 'Bench Press',    defaultSets: 3 },
      { muscle: 'Back',      name: 'Deadlift',       defaultSets: 3 },
      { muscle: 'Legs',      name: 'Barbell Squat',  defaultSets: 3 },
      { muscle: 'Shoulders', name: 'Overhead Press', defaultSets: 3 },
      { muscle: 'Back',      name: 'Pull-Up',        defaultSets: 3 },
      { muscle: 'Core',      name: 'Plank',          defaultSets: 3 },
    ],
  },
  {
    name: 'Upper Body 🏆',
    muscles: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'],
    exercises: [
      { muscle: 'Chest',     name: 'Bench Press',      defaultSets: 4 },
      { muscle: 'Back',      name: 'Barbell Row',      defaultSets: 3 },
      { muscle: 'Shoulders', name: 'Overhead Press',   defaultSets: 3 },
      { muscle: 'Biceps',    name: 'Barbell Curl',     defaultSets: 3 },
      { muscle: 'Triceps',   name: 'Triceps Pushdown', defaultSets: 3 },
      { muscle: 'Shoulders', name: 'Lateral Raise',    defaultSets: 3 },
    ],
  },
]

// ── Daily Challenge Pool (9 challenges) ───────────────────────
export const DAILY_CHALLENGE_POOL = [
  {
    id: 'dc1', type: 'daily',
    title: 'أنهِ جلسة اليوم',
    desc: 'أكمل جلسة تدريبية واحدة على الأقل اليوم',
    icon: '⚡', xp: 50, target: 1,
    check: (sessions) => sessions.filter(s => dayKey(s.date) === todayKey()).length,
  },
  {
    id: 'dc2', type: 'daily',
    title: '10 سيتات مكتملة',
    desc: 'أكمل 10 سيتات على الأقل في جلسة واحدة',
    icon: '🎯', xp: 40, target: 10,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      return todaySessions.reduce((max, s) =>
        Math.max(max, s.exercises.flatMap(e => e.sets).filter(setCounts).length), 0)
    },
  },
  {
    id: 'dc3', type: 'daily',
    title: '3 مجموعات عضلية',
    desc: 'تدرب على 3 مجموعات عضلية مختلفة في يوم واحد',
    icon: '🦾', xp: 60, target: 3,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      const muscles = new Set(todaySessions.flatMap(s => s.exercises.map(e => e.muscle)))
      return muscles.size
    },
  },
  {
    id: 'dc4', type: 'daily',
    title: 'جلسة 45 دقيقة',
    desc: 'أكمل جلسة تدريبية مدتها 45 دقيقة أو أكثر',
    icon: '⏱️', xp: 55, target: 45,
    check: (sessions) => {
      const today = todayKey()
      return sessions.filter(s => dayKey(s.date) === today && s.duration >= 45).length > 0 ? 45 : 0
    },
  },
  {
    id: 'dc5', type: 'daily',
    title: '500 كجم حجم',
    desc: 'ارفع 500 كيلوغرام إجمالي في جلسة واحدة',
    icon: '💪', xp: 65, target: 500,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      return Math.max(0, ...todaySessions.map(s =>
        s.exercises.flatMap(e => e.sets).reduce((t, ss) =>
          t + setVolume(ss), 0)))
    },
  },
  {
    id: 'dc6', type: 'daily',
    title: 'تمرين الصدر اليوم',
    desc: 'قم بتمارين الصدر بـ 3 سيتات على الأقل',
    icon: '🫁', xp: 45, target: 3,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      return todaySessions.flatMap(s => s.exercises.filter(e => e.muscle === 'Chest').flatMap(e => e.sets.filter(setCounts))).length
    },
  },
  {
    id: 'dc7', type: 'daily',
    title: 'تمرين الأرجل اليوم',
    desc: 'قم بتمارين الأرجل بـ 3 سيتات على الأقل',
    icon: '🦵', xp: 45, target: 3,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      return todaySessions.flatMap(s => s.exercises.filter(e => e.muscle === 'Legs').flatMap(e => e.sets.filter(setCounts))).length
    },
  },
  {
    id: 'dc8', type: 'daily',
    title: '5 تمارين مختلفة',
    desc: 'قم بـ 5 تمارين مختلفة في جلسة واحدة',
    icon: '📋', xp: 70, target: 5,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      return Math.max(0, ...todaySessions.map(s => s.exercises.length))
    },
  },
  {
    id: 'dc9', type: 'daily',
    title: 'سجل وزن اليوم',
    desc: 'سجل وزن في كل سيت تكمله اليوم',
    icon: '⚖️', xp: 30, target: 1,
    check: (sessions) => {
      const today = todayKey()
      const todaySessions = sessions.filter(s => dayKey(s.date) === today)
      const hasSetsWithWeight = todaySessions.some(s =>
        s.exercises.some(e => e.sets.some(ss => setCounts(ss) && parseFloat(ss.weight) > 0)))
      return hasSetsWithWeight ? 1 : 0
    },
  },
]

// ── Weekly Challenge Pool (4 challenges) ──────────────────────
export const WEEKLY_CHALLENGE_POOL = [
  {
    id: 'wc1', type: 'weekly',
    title: '4 جلسات هذا الأسبوع',
    desc: 'أكمل 4 جلسات تدريبية خلال 7 أيام',
    icon: '📅', xp: 150, target: 4,
    check: (sessions) => {
      const weekAgo = Date.now() - 7 * 86400000
      return sessions.filter(s => new Date(s.date) > weekAgo).length
    },
  },
  {
    id: 'wc2', type: 'weekly',
    title: 'حجم 5000 كجم أسبوعي',
    desc: 'ارفع 5000 كيلوغرام إجمالي خلال الأسبوع',
    icon: '🏋️', xp: 200, target: 5000,
    check: (sessions) => {
      const weekAgo = Date.now() - 7 * 86400000
      return sessions.filter(s => new Date(s.date) > weekAgo)
        .reduce((t, s) => t + s.exercises.flatMap(e => e.sets)
          .reduce((tt, ss) => tt + setVolume(ss), 0), 0)
    },
  },
  {
    id: 'wc3', type: 'weekly',
    title: 'تدرب على كل مجموعة عضلية',
    desc: 'تدرب على 5 مجموعات عضلية مختلفة هذا الأسبوع',
    icon: '🎯', xp: 180, target: 5,
    check: (sessions) => {
      const weekAgo = Date.now() - 7 * 86400000
      const muscles = new Set(sessions.filter(s => new Date(s.date) > weekAgo)
        .flatMap(s => s.exercises.map(e => e.muscle)))
      return muscles.size
    },
  },
  {
    id: 'wc4', type: 'weekly',
    title: 'ساعتان تدريب أسبوعياً',
    desc: 'اجمع ساعتين من التدريب هذا الأسبوع',
    icon: '⏰', xp: 160, target: 120,
    check: (sessions) => {
      const weekAgo = Date.now() - 7 * 86400000
      return sessions.filter(s => new Date(s.date) > weekAgo)
        .reduce((t, s) => t + (s.duration || 0), 0)
    },
  },
]

// ── Boss Challenges (2 challenges) ────────────────────────────
export const BOSS_CHALLENGES = [
  {
    id: 'bc1', type: 'boss',
    title: 'تحدي الشهر: 20 جلسة',
    desc: 'أكمل 20 جلسة تدريبية في شهر واحد — تحدي الزعيم!',
    icon: '👹', xp: 500, target: 20,
    check: (sessions) => {
      const monthAgo = Date.now() - 30 * 86400000
      return sessions.filter(s => new Date(s.date) > monthAgo).length
    },
  },
  {
    id: 'bc2', type: 'boss',
    title: 'تحدي الأسطورة: 10 طن',
    desc: 'ارفع 10,000 كيلوغرام في جلسة واحدة — إنجاز الأبطال!',
    icon: '🏔️', xp: 750, target: 10000,
    check: (sessions) => {
      return Math.max(0, ...sessions.map(s =>
        s.exercises.flatMap(e => e.sets)
          .reduce((t, ss) => t + setVolume(ss), 0)))
    },
  },
]

// ── Achievements (40 achievements across 4 categories) ────────
export const ACHIEVEMENT_CATS = [
  { id: 'all',       label: 'الكل' },
  { id: 'sessions',  label: 'الجلسات' },
  { id: 'strength',  label: 'القوة' },
  { id: 'streak',    label: 'الالتزام' },
  { id: 'volume',    label: 'الحجم' },
]

export const RARITY_COLORS = {
  common:    { color: '#9CA3AF', label: 'عادي' },
  rare:      { color: '#3B82F6', label: 'نادر' },
  epic:      { color: '#A855F7', label: 'ملحمي' },
  legendary: { color: '#EAB308', label: 'أسطوري' },
}

export const ACHIEVEMENTS = [
  // ── Sessions ──────────────────────────────────────────────────
  {
    id: 'a1', cat: 'sessions', rarity: 'common',
    icon: '🌱', title: 'الخطوة الأولى', desc: 'أنهِ جلستك الأولى', xp: 100,
    check: (sessions) => sessions.length >= 1,
  },
  {
    id: 'a2', cat: 'sessions', rarity: 'common',
    icon: '🏋️', title: '5 جلسات', desc: 'أنهِ 5 جلسات تدريبية', xp: 150,
    check: (sessions) => sessions.length >= 5,
  },
  {
    id: 'a3', cat: 'sessions', rarity: 'common',
    icon: '📋', title: '10 جلسات', desc: 'أنهِ 10 جلسات تدريبية', xp: 200,
    check: (sessions) => sessions.length >= 10,
  },
  {
    id: 'a4', cat: 'sessions', rarity: 'rare',
    icon: '🥈', title: '25 جلسة', desc: 'أنهِ 25 جلسة تدريبية', xp: 300,
    check: (sessions) => sessions.length >= 25,
  },
  {
    id: 'a5', cat: 'sessions', rarity: 'rare',
    icon: '🥇', title: '50 جلسة', desc: 'أنهِ 50 جلسة تدريبية', xp: 500,
    check: (sessions) => sessions.length >= 50,
  },
  {
    id: 'a6', cat: 'sessions', rarity: 'epic',
    icon: '💯', title: '100 جلسة', desc: 'أنهِ 100 جلسة تدريبية', xp: 800,
    check: (sessions) => sessions.length >= 100,
  },
  {
    id: 'a7', cat: 'sessions', rarity: 'legendary',
    icon: '🏆', title: 'مئتا جلسة', desc: 'أنهِ 200 جلسة تدريبية', xp: 1500,
    check: (sessions) => sessions.length >= 200,
  },
  {
    id: 'a8', cat: 'sessions', rarity: 'common',
    icon: '⏱️', title: 'ساعة في الجيم', desc: 'أكمل جلسة مدتها ساعة أو أكثر', xp: 120,
    check: (sessions) => sessions.some(s => (s.duration || 0) >= 60),
  },
  {
    id: 'a9', cat: 'sessions', rarity: 'rare',
    icon: '🕐', title: 'ساعتين متواصلة', desc: 'أكمل جلسة مدتها ساعتين أو أكثر', xp: 250,
    check: (sessions) => sessions.some(s => (s.duration || 0) >= 120),
  },
  {
    id: 'a10', cat: 'sessions', rarity: 'common',
    icon: '🌅', title: 'رياضي الصباح', desc: 'سجل 3 جلسات في يوم واحد', xp: 180,
    check: (sessions) => {
      const byday = {}
      sessions.forEach(s => {
        const d = dayKey(s.date)
        byday[d] = (byday[d] || 0) + 1
      })
      return Object.values(byday).some(c => c >= 3)
    },
  },
  // ── Strength ──────────────────────────────────────────────────
  {
    id: 'b1', cat: 'strength', rarity: 'common',
    icon: '🏋️', title: 'أول 100 كجم', desc: 'ارفع 100 كجم في أي تمرين', xp: 150,
    check: (sessions) => sessions.some(s =>
      s.exercises.some(e => e.sets.some(ss => setCounts(ss) && parseFloat(ss.weight) >= 100))),
  },
  {
    id: 'b2', cat: 'strength', rarity: 'rare',
    icon: '⚡', title: '140 كجم', desc: 'ارفع 140 كجم في أي تمرين', xp: 300,
    check: (sessions) => sessions.some(s =>
      s.exercises.some(e => e.sets.some(ss => setCounts(ss) && parseFloat(ss.weight) >= 140))),
  },
  {
    id: 'b3', cat: 'strength', rarity: 'epic',
    icon: '🦁', title: '180 كجم', desc: 'ارفع 180 كجم في أي تمرين', xp: 500,
    check: (sessions) => sessions.some(s =>
      s.exercises.some(e => e.sets.some(ss => setCounts(ss) && parseFloat(ss.weight) >= 180))),
  },
  {
    id: 'b4', cat: 'strength', rarity: 'legendary',
    icon: '👑', title: 'تحدي 200 كجم', desc: 'ارفع 200 كجم في أي تمرين', xp: 1000,
    check: (sessions) => sessions.some(s =>
      s.exercises.some(e => e.sets.some(ss => parseFloat(ss.weight) >= 200))),
  },
  {
    id: 'b5', cat: 'strength', rarity: 'common',
    icon: '🎯', title: '15 سيت في جلسة', desc: 'أكمل 15 سيت في جلسة واحدة', xp: 120,
    check: (sessions) => sessions.some(s =>
      s.exercises.flatMap(e => e.sets).filter(setCounts).length >= 15),
  },
  {
    id: 'b6', cat: 'strength', rarity: 'rare',
    icon: '🔥', title: '30 سيت في جلسة', desc: 'أكمل 30 سيت في جلسة واحدة', xp: 250,
    check: (sessions) => sessions.some(s =>
      s.exercises.flatMap(e => e.sets).filter(setCounts).length >= 30),
  },
  {
    id: 'b7', cat: 'strength', rarity: 'common',
    icon: '🏗️', title: 'بناء الأساس', desc: 'قم بـ Deadlift و Bench Press في نفس الجلسة', xp: 130,
    check: (sessions) => sessions.some(s => {
      const names = s.exercises.map(e => e.name)
      return names.includes('Deadlift') && names.includes('Bench Press')
    }),
  },
  {
    id: 'b8', cat: 'strength', rarity: 'epic',
    icon: '🦍', title: 'الثلاثية الكبرى', desc: 'قم بـ Deadlift و Squat و Bench Press في نفس الجلسة', xp: 400,
    check: (sessions) => sessions.some(s => {
      const names = s.exercises.map(e => e.name)
      return names.includes('Deadlift') && names.includes('Barbell Squat') && names.includes('Bench Press')
    }),
  },
  {
    id: 'b9', cat: 'strength', rarity: 'rare',
    icon: '🌊', title: 'تنوع العضلات', desc: 'تدرب على 6 مجموعات عضلية مختلفة في جلسة واحدة', xp: 280,
    check: (sessions) => sessions.some(s =>
      new Set(s.exercises.map(e => e.muscle)).size >= 6),
  },
  {
    id: 'b10', cat: 'strength', rarity: 'legendary',
    icon: '🧠', title: 'عقل المحارب', desc: 'أكمل 500 سيت إجمالية عبر كل جلساتك', xp: 800,
    check: (sessions) =>
      sessions.flatMap(s => s.exercises.flatMap(e => e.sets)).filter(setCounts).length >= 500,
  },
  // ── Streak ────────────────────────────────────────────────────
  {
    id: 'c1', cat: 'streak', rarity: 'common',
    icon: '🔥', title: '3 أيام متواصلة', desc: 'التزم بخطتك 3 أيام متتالية — تمريناً أو راحة', xp: 100,
    check: (s, xp, streak) => streak >= 3,
  },
  {
    id: 'c2', cat: 'streak', rarity: 'common',
    icon: '🔥🔥', title: 'أسبوع نار', desc: 'التزم بخطتك 7 أيام متتالية — تمريناً أو راحة', xp: 250,
    check: (s, xp, streak) => streak >= 7,
  },
  {
    id: 'c3', cat: 'streak', rarity: 'rare',
    icon: '🔥🔥🔥', title: 'أسبوعان متواصلان', desc: 'التزم بخطتك 14 يوماً متتالياً — تمريناً أو راحة', xp: 450,
    check: (s, xp, streak) => streak >= 14,
  },
  {
    id: 'c4', cat: 'streak', rarity: 'epic',
    icon: '🌙', title: 'شهر النار', desc: 'التزم بخطتك 30 يوماً متتالياً — تمريناً أو راحة', xp: 800,
    check: (s, xp, streak) => streak >= 30,
  },
  {
    id: 'c5', cat: 'streak', rarity: 'legendary',
    icon: '⚡', title: 'لا يُوقَف', desc: 'التزم بخطتك 60 يوماً متتالياً — تمريناً أو راحة', xp: 2000,
    check: (s, xp, streak) => streak >= 60,
  },
  {
    id: 'c6', cat: 'streak', rarity: 'legendary',
    icon: '🌟', title: 'أسطورة اليد الحديدية', desc: 'التزم بخطتك 100 يوم متتالٍ — تمريناً أو راحة', xp: 3000,
    check: (s, xp, streak) => streak >= 100,
  },
  {
    id: 'c7', cat: 'streak', rarity: 'common',
    icon: '📅', title: 'عاد من جديد', desc: 'ابدأ من جديد بعد انقطاع — كل يوم فرصة جديدة', xp: 50,
    check: (sessions) => sessions.length >= 1,
  },
  {
    id: 'c8', cat: 'streak', rarity: 'rare',
    icon: '🏆', title: '5 أيام هذا الأسبوع', desc: 'تدرب 5 أيام في أسبوع واحد', xp: 200,
    check: (sessions) => {
      const weekAgo = Date.now() - 7 * 86400000
      const days = new Set(sessions.filter(s => new Date(s.date) > weekAgo).map(s => dayKey(s.date)))
      return days.size >= 5
    },
  },
  {
    id: 'c9', cat: 'streak', rarity: 'epic',
    icon: '💎', title: 'ملتزم بالأهداف', desc: 'لا تغب عن الجيم أكثر من يومين متتاليين لمدة شهر', xp: 600,
    check: (sessions) => {
      if (sessions.length < 5) return false
      const monthAgo = Date.now() - 30 * 86400000
      const monthSessions = sessions.filter(s => new Date(s.date) > monthAgo)
      if (monthSessions.length < 5) return false
      const days = [...new Set(monthSessions.map(s => dayKey(s.date)))].sort()
      for (let i = 1; i < days.length; i++) {
        const diff = (new Date(days[i]) - new Date(days[i - 1])) / 86400000
        if (diff > 3) return false
      }
      return true
    },
  },
  {
    id: 'c10', cat: 'streak', rarity: 'rare',
    icon: '📆', title: 'الشهر كامل', desc: 'سجل جلسات في 20 يوم مختلف خلال شهر واحد', xp: 400,
    check: (sessions) => {
      const monthAgo = Date.now() - 30 * 86400000
      const days = new Set(sessions.filter(s => new Date(s.date) > monthAgo).map(s => dayKey(s.date)))
      return days.size >= 20
    },
  },
  // ── Volume ────────────────────────────────────────────────────
  {
    id: 'd1', cat: 'volume', rarity: 'common',
    icon: '📦', title: 'أول طن', desc: 'ارفع 1000 كجم في جلسة واحدة', xp: 150,
    check: (sessions) => sessions.some(s =>
      s.exercises.flatMap(e => e.sets)
        .reduce((t, ss) => t + setVolume(ss), 0) >= 1000),
  },
  {
    id: 'd2', cat: 'volume', rarity: 'rare',
    icon: '📦📦', title: '5 طن في جلسة', desc: 'ارفع 5000 كجم في جلسة واحدة', xp: 300,
    check: (sessions) => sessions.some(s =>
      s.exercises.flatMap(e => e.sets)
        .reduce((t, ss) => t + setVolume(ss), 0) >= 5000),
  },
  {
    id: 'd3', cat: 'volume', rarity: 'epic',
    icon: '🏔️', title: '10 طن في جلسة', desc: 'ارفع 10,000 كجم في جلسة واحدة', xp: 600,
    check: (sessions) => sessions.some(s =>
      s.exercises.flatMap(e => e.sets)
        .reduce((t, ss) => t + setVolume(ss), 0) >= 10000),
  },
  {
    id: 'd4', cat: 'volume', rarity: 'legendary',
    icon: '🌋', title: 'جبل من الحديد', desc: 'ارفع 100,000 كجم إجمالي عبر كل جلساتك', xp: 1000,
    check: (sessions) =>
      sessions.reduce((t, s) => t + s.exercises.flatMap(e => e.sets)
        .reduce((tt, ss) => tt + setVolume(ss), 0), 0) >= 100000,
  },
  {
    id: 'd5', cat: 'volume', rarity: 'legendary',
    icon: '🪐', title: 'نجم الأثقال', desc: 'ارفع 1,000,000 كجم إجمالياً — مليون! ', xp: 5000,
    check: (sessions) =>
      sessions.reduce((t, s) => t + s.exercises.flatMap(e => e.sets)
        .reduce((tt, ss) => tt + setVolume(ss), 0), 0) >= 1000000,
  },
  {
    id: 'd6', cat: 'volume', rarity: 'common',
    icon: '⚖️', title: 'وزن ثابت', desc: 'دوّن الوزن في 10 سيتات', xp: 80,
    check: (sessions) =>
      sessions.flatMap(s => s.exercises.flatMap(e => e.sets))
        .filter(ss => parseFloat(ss.weight) > 0).length >= 10,
  },
  {
    id: 'd7', cat: 'volume', rarity: 'rare',
    icon: '📊', title: 'بيانات دقيقة', desc: 'دوّن الوزن في 100 سيت', xp: 200,
    check: (sessions) =>
      sessions.flatMap(s => s.exercises.flatMap(e => e.sets))
        .filter(ss => parseFloat(ss.weight) > 0).length >= 100,
  },
  {
    id: 'd8', cat: 'volume', rarity: 'common',
    icon: '🎪', title: 'تنوع ممتاز', desc: 'تدرب على 5 تمارين مختلفة تماماً', xp: 100,
    check: (sessions) =>
      new Set(sessions.flatMap(s => s.exercises.map(e => e.name))).size >= 5,
  },
  {
    id: 'd9', cat: 'volume', rarity: 'epic',
    icon: '🧬', title: 'مكتبة الحركات', desc: 'تدرب على 20 تمريناً مختلفاً عبر جلساتك', xp: 400,
    check: (sessions) =>
      new Set(sessions.flatMap(s => s.exercises.map(e => e.name))).size >= 20,
  },
  {
    id: 'd10', cat: 'volume', rarity: 'epic',
    icon: '🌊', title: 'موجة الحجم', desc: 'ارفع 50,000 كجم في أسبوع واحد', xp: 700,
    check: (sessions) => {
      const weekAgo = Date.now() - 7 * 86400000
      return sessions.filter(s => new Date(s.date) > weekAgo)
        .reduce((t, s) => t + s.exercises.flatMap(e => e.sets)
          .reduce((tt, ss) => tt + setVolume(ss), 0), 0) >= 50000
    },
  },
]

// ── Rest Timer Presets (seconds) ──────────────────────────────
export const REST_PRESETS = [45, 60, 90, 120, 180]

// ── Nav Tabs (RTL order: Profile | Achievements | Challenges | Workout | Home) ─
export const NAV_TABS = [
  { id: 'home',         label: 'الرئيسية', icon: '🏠' },
  { id: 'workout',      label: 'تمرين',    icon: '⚔️' },
  { id: 'exercises',    label: 'التمارين', icon: '📚' },
  { id: 'achievements', label: 'جوائز',    icon: '🏆' },
  { id: 'profile',      label: 'الملف',    icon: '👤' },
]
// Settings accessible via gear icon in header (not a nav tab)

export const PLAN_TEMPLATE = {
  version: '1.0',
  planName: 'اسم الخطة',
  startDate: todayKey(),
  durationWeeks: 12,
  goal: 'muscle',
  weeklySchedule: [
    {
      dayOfWeek: 1,
      name: 'Push Day',
      exercises: [
        { muscle: 'Chest',     name: 'Bench Press',      sets: 4, repsMin: 8,  repsMax: 12, restSeconds: 120 },
        { muscle: 'Chest',     name: 'Incline Bench Press', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 },
        { muscle: 'Shoulders', name: 'Overhead Press',   sets: 3, repsMin: 8,  repsMax: 10, restSeconds: 120 },
        { muscle: 'Shoulders', name: 'Lateral Raise',    sets: 4, repsMin: 12, repsMax: 15, restSeconds: 60  },
        { muscle: 'Triceps',   name: 'Triceps Pushdown', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
      ],
    },
    {
      dayOfWeek: 3,
      name: 'Pull Day',
      exercises: [
        { muscle: 'Back',   name: 'Deadlift',      sets: 4, repsMin: 5,  repsMax: 8,  restSeconds: 180 },
        { muscle: 'Back',   name: 'Lat Pulldown',  sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
        { muscle: 'Back',   name: 'Barbell Row',   sets: 3, repsMin: 8,  repsMax: 10, restSeconds: 120 },
        { muscle: 'Biceps', name: 'Barbell Curl',  sets: 3, repsMin: 10, repsMax: 12, restSeconds: 60  },
        { muscle: 'Biceps', name: 'Hammer Curl',   sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60  },
      ],
    },
    {
      dayOfWeek: 5,
      name: 'Legs Day',
      exercises: [
        { muscle: 'Legs', name: 'Barbell Squat',     sets: 4, repsMin: 6,  repsMax: 10, restSeconds: 180 },
        { muscle: 'Legs', name: 'Romanian Deadlift', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 120 },
        { muscle: 'Legs', name: 'Leg Press',         sets: 3, repsMin: 10, repsMax: 15, restSeconds: 90  },
        { muscle: 'Legs', name: 'Leg Extension',     sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60  },
        { muscle: 'Legs', name: 'Standing Calf Raise',        sets: 4, repsMin: 15, repsMax: 20, restSeconds: 45  },
      ],
    },
  ],
}

export const AI_PLAN_PROMPT = `أنا أستخدم تطبيق مران (MERAN) لتتبع التمارين. أحتاج منك ملء الـ JSON التالي بخطة تمرين مخصصة بناءً على [PDF/الفيديو/البرنامج] المرفق.

قواعد مهمة:
- قيم "muscle" يجب أن تكون فقط من: Chest, Back, Shoulders, Legs, Biceps, Triceps, Core, Cardio
- "dayOfWeek": 0=الأحد، 1=الاثنين، 2=الثلاثاء، 3=الأربعاء، 4=الخميس، 5=الجمعة، 6=السبت
- "goal": muscle | strength | fat_loss | endurance | recomp | maintain
- أبقِ نفس هيكل JSON بالضبط، فقط غيّر القيم

هيكل JSON:
TEMPLATE_PLACEHOLDER

أعطني الـ JSON المكتمل فقط بدون أي شرح إضافي.`

export const NOTIFICATION_MESSAGES = {
  morning: [
    { title: '🌅 صباح التحدي', body: 'كل يوم فرصة جديدة تكون أقوى من أمس.' },
    { title: '⚔️ يوم جديد', body: 'المحارب الحقيقي لا ينتظر الحافز — هو يصنعه.' },
    { title: '💜 صباح الطاقة', body: 'بدنك ينتظر التحدي — أطعمه الحركة اليوم.' },
    { title: '🔥 بداية النهار', body: 'الفرق بينك وبين أهدافك: الاستمرارية.' },
    { title: '🌄 الصباح للأبطال', body: 'اليوم تكتب صفحة جديدة في رحلتك.' },
    { title: '🚀 السرّ إنك تبدأ', body: 'ما تحتاج حماس، تحتاج أول خطوة.' },
    { title: '📅 سنة من الحين', body: 'بتشكر نفسك إنك بديت اليوم.' },
  ],
  tip: [
    { title: '💡 نصيحة التمرين', body: 'استرح دقيقتين بين السيتات للعضلات الكبيرة.' },
    { title: '📊 معلومة عضلية', body: 'العضلة تنمو وقت الراحة لا وقت التمرين — نم جيداً.' },
    { title: '🔬 علم الجسم', body: 'الحمل التدريجي هو السر الوحيد للنمو العضلي.' },
    { title: '⚡ تقنية السيت', body: 'البطء في الإرجاع أكثر فائدة من السرعة في الرفع.' },
    { title: '🏋️ حكمة الجيم', body: 'الشكل الصحيح أهم من الوزن — الإصابة تضيع أشهر.' },
    { title: '💧 تذكير مائي', body: 'اشرب ماءً الآن — الجفاف يقلل قوتك ٢٠٪.' },
    { title: '🧠 نصيحة ذهنية', body: 'تخيل العضلة تعمل أثناء التمرين — أثبتها الأبحاث.' },
    { title: '🥩 بروتين اليوم', body: 'تناول بروتيناً بعد التمرين بـ 30 دقيقة للحصول على أفضل نتيجة.' },
  ],
  hydration: [
    { title: '💧 حان وقت الماء', body: 'اشرب ٥٠٠مل ماء الآن — جسمك يحتاجه.' },
    { title: '🥤 تذكير مائي', body: 'الجفاف يقلل الأداء ٢٠٪ — اشرب الآن!' },
    { title: '⚗️ الهيدرا أولاً', body: 'لا تنسَ الماء — هو الأساس قبل أي مكمل.' },
  ],
  workout: [
    { title: '⚔️ حان وقت الجيم!', body: 'الجيم ينتظرك — هيا نحصد القوة اليوم!' },
    { title: '💪 لا عذر اليوم!', body: 'أغلق الهاتف وافتح الشنطة — وقت التمرين.' },
    { title: '🔥 النار تشتعل!', body: 'جسمك جاهز والجيم ينتظر — قم الآن.' },
    { title: '⚡ انطلق يا بطل!', body: 'كل جلسة تمرين تقربك من النسخة الأفضل.' },
    { title: '🏆 وقت الإنجاز!', body: 'المحاربون لا يتأخرون — حان دورك.' },
    { title: '⏱️ الوقت ما يرجع', body: 'كل دقيقة تأجيل سيت ضايع.' },
    { title: '🧱 طوبة اليوم', body: 'سيت واحد اليوم أحسن من عشرة بكرة.' },
    { title: '😄 تذكير صادق', body: 'الأعذار ما تحرق سعرات.' },
  ],
  evening: [
    { title: '🌙 مراجعة اليوم', body: 'هل أكملت تمرينك اليوم؟ سجّله في التطبيق.' },
    { title: '⭐ يوم قوي آخر', body: 'الاستمرارية هي الفوز — فخور بك اليوم.' },
    { title: '😴 قبل النوم', body: 'النوم الجيد = نمو عضلي أفضل — استرح مبكراً.' },
    { title: '🗓️ جهّز لغد', body: 'جهّز شنطتك الآن حتى لا يكون لديك عذر غداً.' },
    { title: '💜 احتفل بنفسك', body: 'كل يوم تستمر فيه هو انتصار — أنت رائع.' },
    { title: '🌱 العضلة تنمو الحين', body: 'نمت زين = تمرّنت زين.' },
    { title: '📊 خلّ الأرقام تتكلم', body: 'راجع جلستك — التقدّم يبان بالأرقام لا بالإحساس.' },
  ],
}

export const WORKOUT_TIME_HOURS = {
  'الصباح':  7,
  'الظهيرة': 12,
  'المساء':  17,
  'الليل':   20,
}

// ── XP Rates ──────────────────────────────────────────────────
export const XP_RATES = {
  set_done:       10,
  session_finish: 50,
  session_hour:   30,
  challenge:      1,
}

// ── Built-in Workout Programs ─────────────────────────────────
export const BUILT_IN_PLANS = [
  {
    planId:       'machine_beginner_3day',
    planName:     'خطة المبتدئ — ماشينات فقط',
    description:  'برنامج 3 أيام أسبوعياً للمبتدئين باستخدام الماشينات فقط — آمن وفعال لبناء القاعدة العضلية بدون خوف من الإصابة.',
    durationWeeks: 6,
    daysPerWeek:  '3',
    difficulty:   'مبتدئ',
    tags:         ['ماشينات', '3 أيام', 'مبتدئ', 'آمن للمفاصل'],
    goal:         'muscle',
    weeklySchedule: [
      {
        name: 'Push — صدر، أكتاف، ترايسبس',
        exercises: [
          { name: 'Hammer Strength Machine Bench Press', muscle: 'Chest',     sets: 4, repsMin: 10, repsMax: 10, restSeconds: 120 },
          { name: 'Machine Incline Press',               muscle: 'Chest',     sets: 3, repsMin: 12, repsMax: 15, restSeconds: 90  },
          { name: 'Pec Deck',                        muscle: 'Chest',     sets: 3, repsMin: 12, repsMax: 15, restSeconds: 90  },
          { name: 'Machine Shoulder Press',              muscle: 'Shoulders', sets: 4, repsMin: 10, repsMax: 10, restSeconds: 120 },
          { name: 'Machine Lateral Raise',               muscle: 'Shoulders', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 90  },
          { name: 'Triceps Pushdown',                muscle: 'Triceps',   sets: 3, repsMin: 12, repsMax: 15, restSeconds: 90  },
        ],
      },
      {
        name: 'Pull — ظهر، بايسبس',
        exercises: [
          { name: 'Lat Pulldown',          muscle: 'Back',   sets: 4, repsMin: 10, repsMax: 10, restSeconds: 120 },
          { name: 'Seated Cable Row',             muscle: 'Back',   sets: 4, repsMin: 10, repsMax: 10, restSeconds: 120 },
          { name: 'Machine Pullover',      muscle: 'Back',   sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
          { name: 'Machine Preacher Curl', muscle: 'Biceps', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
          { name: 'Cable Hammer Curls',    muscle: 'Biceps', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
        ],
      },
      {
        name: 'Legs — أرجل',
        exercises: [
          { name: 'Hack Squat',             muscle: 'Legs', sets: 4, repsMin: 10, repsMax: 10, restSeconds: 150 },
          { name: 'Leg Press',              muscle: 'Legs', sets: 4, repsMin: 10, repsMax: 10, restSeconds: 150 },
          { name: 'Leg Curl',               muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
          { name: 'Leg Extension',          muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
          { name: 'Machine Glute Kickbacks',muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90  },
          { name: 'Standing Calf Raise',             muscle: 'Legs', sets: 3, repsMin: 15, repsMax: 15, restSeconds: 60  },
        ],
      },
    ],
  },
  {
    planId:       'ppl_alex_lueth_v2',
    planName:     'Push Pull Legs — Alex Lueth',
    description:  'برنامج 5-6 أيام أسبوعياً مبني على العلم لبناء العضلات وحرق الدهون، من خبرة 20 سنة في التدريب.',
    durationWeeks: 6,
    daysPerWeek:  '5-6',
    difficulty:   'متوسط–متقدم',
    tags:         ['PPL', 'هايبرتروفي', 'جيم تجاري'],
    goal:         'muscle',
    weeklySchedule: [
      {
        name: 'Push A — صدر، أكتاف، ترايسبس',
        exercises: [
          { name: 'Bench Press',              muscle: 'Chest',     sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Dumbbell Shoulder Press',   muscle: 'Shoulders', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Pec Deck',     muscle: 'Chest',     sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 120 },
          { name: 'Machine Reverse Fly',              muscle: 'Shoulders', sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Cable Overhead Triceps Extension', muscle: 'Triceps',   sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Cable Lateral Raise',              muscle: 'Shoulders', sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Triceps Pushdown',           muscle: 'Triceps',   sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
        ],
      },
      {
        name: 'Pull A — ظهر، بايسبس',
        exercises: [
          { name: 'Pull-Up',                    muscle: 'Back',    sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Dumbbell Row',    muscle: 'Back',    sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Dumbbell Farmers Carry',     muscle: 'Back',    sets: 3, repsMin: 1,  repsMax: 1,  restSeconds: 150 },
          { name: 'Seated Cable Row', muscle: 'Back',    sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 150 },
          { name: 'Barbell Reverse Curl',       muscle: 'Biceps',  sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Dumbbell Curl',  muscle: 'Biceps',  sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Cable Core Rotation',        muscle: 'Core',    sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 90  },
        ],
      },
      {
        name: 'Legs A — أرجل',
        exercises: [
          { name: 'Barbell Squat',          muscle: 'Legs', sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 180 },
          { name: 'Dumbbell Romanian Deadlift',  muscle: 'Legs', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Dumbbell Lunge',              muscle: 'Legs', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 120 },
          { name: 'Seated Leg Curl',             muscle: 'Legs', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 90  },
          { name: 'Smith Machine Calf Raise',    muscle: 'Legs', sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 90  },
          { name: 'Machine Hip Abduction',       muscle: 'Legs', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 90  },
          { name: 'Hanging Leg Raise',           muscle: 'Core', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 90  },
        ],
      },
      {
        name: 'Push B — صدر، أكتاف، ترايسبس',
        exercises: [
          { name: 'Incline Dumbbell Press',    muscle: 'Chest',     sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Skull Crusher',                  muscle: 'Triceps',   sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 150 },
          { name: 'Cable Fly',   muscle: 'Chest',     sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 120 },
          { name: 'Lateral Raise',          muscle: 'Shoulders', sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Reverse Fly',            muscle: 'Shoulders', sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Cable Triceps Kickback',          muscle: 'Triceps',   sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Cable Crunch',                    muscle: 'Core',      sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
        ],
      },
      {
        name: 'Pull B — ظهر، بايسبس',
        exercises: [
          { name: 'Lat Pulldown',        muscle: 'Back',   sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Barbell Row',         muscle: 'Back',   sets: 4, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Straight Arm Pulldown',   muscle: 'Back',   sets: 4, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Barbell Curl',                  muscle: 'Biceps', sets: 4, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Dumbbell Shrug',                muscle: 'Back',   sets: 4, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Dumbbell Concentration Curl',   muscle: 'Biceps', sets: 4, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Dumbbell Side Bend',            muscle: 'Core',   sets: 4, repsMin: 8,  repsMax: 15, restSeconds: 90  },
        ],
      },
      {
        name: 'Legs B — أرجل',
        exercises: [
          { name: 'Bulgarian Split Squat',         muscle: 'Legs', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Hip Thrust',            muscle: 'Legs', sets: 3, repsMin: 6,  repsMax: 15, restSeconds: 150 },
          { name: 'Leg Extension',                 muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Lying Leg Curl',                muscle: 'Legs', sets: 4, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Dumbbell Calf Raise',           muscle: 'Legs', sets: 4, repsMin: 8,  repsMax: 20, restSeconds: 90  },
          { name: 'Machine Hip Adduction',         muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
        ],
      },
    ],
  },
  {
    planId:       'home_workout_explosive',
    planName:     'التمارين المنزلية + انفجارية',
    description:  'خطة 4 أيام أسبوعياً تجمع بين تدريب القوة وبناء العضلات والقوة الانفجارية. تعتمد على الدمبل والباربل والعقلة ووزن الجسم فقط — مثالية للتدريب في المنزل دون الحاجة لأجهزة الجيم.',
    durationWeeks: 8,
    daysPerWeek:  '4',
    difficulty:   'متوسط',
    tags:         ['منزلي', 'بناء عضلات', 'قوة انفجارية', 'دمبل', 'باربل', 'عقلة', '4 أيام'],
    goal:         'muscle',
    weeklySchedule: [
      {
        name: 'Upper A — صدر، ظهر، كتف، ذراعين',
        exercises: [
          { name: 'Pull-Up',                    muscle: 'Back',      sets: 4, repsMin: 5,  repsMax: 10, restSeconds: 120 },
          { name: 'Bench Press',                muscle: 'Chest',     sets: 4, repsMin: 6,  repsMax: 12, restSeconds: 120 },
          { name: 'Dumbbell Row',    muscle: 'Back',      sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Incline Dumbbell Press',     muscle: 'Chest',     sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Lateral Raise',     muscle: 'Shoulders', sets: 3, repsMin: 12, repsMax: 20, restSeconds: 60  },
          { name: 'Dumbbell Curl',              muscle: 'Biceps',    sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 60  },
          { name: 'Overhead Triceps Extension', muscle: 'Triceps',   sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 60  },
        ],
      },
      {
        name: 'Lower A — أرجل، مؤخرة، سمانة، بطن',
        exercises: [
          { name: 'Barbell Squat',              muscle: 'Legs', sets: 4, repsMin: 8,  repsMax: 12, restSeconds: 120 },
          { name: 'Bulgarian Split Squat',      muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Dumbbell Romanian Deadlift', muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Lying Leg Curl',             muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
          { name: 'Dumbbell Calf Raise',        muscle: 'Legs', sets: 4, repsMin: 12, repsMax: 20, restSeconds: 60  },
          { name: 'Plank',                      muscle: 'Core', sets: 3, repsMin: 30, repsMax: 60, restSeconds: 60  },
        ],
      },
      {
        name: 'Upper B — ظهر، كتف، صدر، ذراعين',
        exercises: [
          { name: 'Barbell Row',    muscle: 'Back',      sets: 4, repsMin: 6,  repsMax: 12, restSeconds: 120 },
          { name: 'Dumbbell Shoulder Press',  muscle: 'Shoulders', sets: 3, repsMin: 6,  repsMax: 12, restSeconds: 90  },
          { name: 'Incline Dumbbell Press',   muscle: 'Chest',     sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 90  },
          { name: 'Pull-Up',                  muscle: 'Back',      sets: 3, repsMin: 5,  repsMax: 10, restSeconds: 120 },
          { name: 'Reverse Fly',     muscle: 'Shoulders', sets: 3, repsMin: 12, repsMax: 20, restSeconds: 60  },
          { name: 'Hammer Curl',              muscle: 'Biceps',    sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 60  },
          { name: 'Skull Crusher',           muscle: 'Triceps',   sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 60  },
        ],
      },
      {
        name: 'Explosive Full Body — انفجاري، مؤخرة، بطن',
        exercises: [
          { name: 'Squat Jump',          muscle: 'Legs',      sets: 4, repsMin: 3,  repsMax: 5,  restSeconds: 120 },
          { name: 'Broad Jump',          muscle: 'Legs',      sets: 4, repsMin: 3,  repsMax: 3,  restSeconds: 120 },
          { name: 'Explosive Push-Up',   muscle: 'Chest',     sets: 4, repsMin: 3,  repsMax: 6,  restSeconds: 120 },
          { name: 'Dumbbell Jump Squat', muscle: 'Legs',      sets: 3, repsMin: 4,  repsMax: 6,  restSeconds: 90  },
          { name: 'Dumbbell Push Press', muscle: 'Shoulders', sets: 3, repsMin: 5,  repsMax: 8,  restSeconds: 90  },
          { name: 'Hip Thrust',  muscle: 'Legs',      sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Dumbbell Calf Raise', muscle: 'Legs',      sets: 3, repsMin: 12, repsMax: 20, restSeconds: 60  },
          { name: 'Hanging Leg Raise',   muscle: 'Core',      sets: 3, repsMin: 8,  repsMax: 15, restSeconds: 60  },
        ],
      },
    ],
  },
  // علوي/سفلي: يومين علوي ويومين سفلي بالدور (طلبه صاحب حمزة). Every
  // exercise is one the app already has a picture for (EXERCISE_MEDIA),
  // and the leg days use the stills حمزة confirmed (the lying leg curl,
  // the dumbbell Romanian deadlift) rather than the ones he marked wrong.
  {
    planId:       'upper_lower_4day',
    planName:     'علوي/سفلي — 4 أيام',
    description:  'خطة 4 أيام بالدور: يوم علوي ويوم سفلي، مرتين. كل عضلة تتمرّن مرتين بالأسبوع، بأجهزة الجيم والدمبل والبار.',
    durationWeeks: 8,
    daysPerWeek:  '4',
    difficulty:   'مبتدئ–متوسط',
    tags:         ['علوي/سفلي', '4 أيام', 'جيم تجاري'],
    goal:         'muscle',
    weeklySchedule: [
      {
        name: 'Upper A — صدر، ظهر، أكتاف، ذراعين',
        exercises: [
          { name: 'Bench Press',            muscle: 'Chest',     sets: 4, repsMin: 6,  repsMax: 10, restSeconds: 120 },
          { name: 'Lat Pulldown',           muscle: 'Back',      sets: 4, repsMin: 8,  repsMax: 12, restSeconds: 120 },
          { name: 'Machine Shoulder Press', muscle: 'Shoulders', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Seated Cable Row',       muscle: 'Back',      sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Lateral Raise',          muscle: 'Shoulders', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60  },
          { name: 'Dumbbell Curl',          muscle: 'Biceps',    sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
          { name: 'Triceps Pushdown',       muscle: 'Triceps',   sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
        ],
      },
      {
        name: 'Lower A — فخذ، أرداف، سمانة، بطن',
        exercises: [
          { name: 'Barbell Squat',          muscle: 'Legs', sets: 4, repsMin: 6,  repsMax: 10, restSeconds: 150 },
          { name: 'Romanian Deadlift',      muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 120 },
          { name: 'Leg Extension',          muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 75  },
          { name: 'Lying Leg Curl',         muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 75  },
          { name: 'Standing Calf Raise',    muscle: 'Legs', sets: 4, repsMin: 10, repsMax: 15, restSeconds: 60  },
          { name: 'Cable Crunch',           muscle: 'Core', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
        ],
      },
      {
        name: 'Upper B — ظهر، صدر، أكتاف، ذراعين',
        exercises: [
          { name: 'Incline Dumbbell Press', muscle: 'Chest',     sets: 4, repsMin: 8,  repsMax: 12, restSeconds: 120 },
          { name: 'Chest-Supported Row',    muscle: 'Back',      sets: 4, repsMin: 8,  repsMax: 12, restSeconds: 120 },
          { name: 'Pull-Up',                muscle: 'Back',      sets: 3, repsMin: 5,  repsMax: 10, restSeconds: 120 },
          { name: 'Cable Fly',              muscle: 'Chest',     sets: 3, repsMin: 12, repsMax: 15, restSeconds: 75  },
          { name: 'Face Pull',              muscle: 'Back',      sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60  },
          { name: 'Hammer Curl',            muscle: 'Biceps',    sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
          { name: 'Overhead Triceps',       muscle: 'Triceps',   sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
        ],
      },
      {
        name: 'Lower B — فخذ، أرداف، سمانة، بطن',
        exercises: [
          { name: 'Leg Press',                  muscle: 'Legs', sets: 4, repsMin: 10, repsMax: 15, restSeconds: 120 },
          { name: 'Bulgarian Split Squat',      muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Dumbbell Romanian Deadlift', muscle: 'Legs', sets: 3, repsMin: 8,  repsMax: 12, restSeconds: 90  },
          { name: 'Lying Leg Curl',             muscle: 'Legs', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 75  },
          { name: 'Dumbbell Calf Raise',        muscle: 'Legs', sets: 4, repsMin: 12, repsMax: 20, restSeconds: 60  },
          { name: 'Hanging Knee Raise',         muscle: 'Core', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60  },
        ],
      },
    ],
  },
]

// ── Exercise Alternatives (machine busy / unavailable) ────────
// Ordered fallbacks for the same muscle + movement pattern. The
// "استبدال التمرين" button cycles: original → 1 → 2 → 3 → original.
// Sets, reps, and rest never change — only the exercise name.
const CURATED_ALTERNATIVES = {
  // ── Push day ────────────────────────────────────────────────
  'Hammer Strength Machine Bench Press': [
    'Chest Press Machine', 'Smith Machine Bench Press', 'Cable Chest Press',
  ],
  'Machine Incline Press': [
    'Smith Machine Incline Bench Press', 'Incline Dumbbell Press', 'Low-to-High Cable Press',
  ],
  'Pec Deck': [
    'Cable Fly', 'Standing Cable Fly', 'Resistance Band Fly',
  ],
  'Machine Shoulder Press': [
    'Smith Machine Shoulder Press', 'Seated Dumbbell Shoulder Press', 'Cable Shoulder Press',
  ],
  'Machine Lateral Raise': [
    'Cable Lateral Raise', 'Dumbbell Lateral Raise', 'Leaning Cable Lateral Raise',
  ],
  'Triceps Pushdown': [
    'Rope Triceps Pushdown', 'Overhead Cable Triceps Extension', 'Assisted Dips',
  ],
  // ── Pull day ────────────────────────────────────────────────
  'Lat Pulldown': [
    'Assisted Pull-Up Machine', 'Single Arm Lat Pulldown', 'Straight Arm Pulldown',
  ],
  'Seated Cable Row': [
    'Chest Supported Row Machine', 'Hammer Strength Row', 'Single Arm Cable Row',
  ],
  'Machine Pullover': [
    'Straight Arm Cable Pulldown', 'Lat Prayer Pulldown', 'Dumbbell Pullover',
  ],
  'Machine Preacher Curl': [
    'Cable Preacher Curl', 'EZ Bar Preacher Curl', 'Seated Dumbbell Curl',
  ],
  'Cable Hammer Curls': [
    'Dumbbell Hammer Curl', 'Rope Hammer Curl', 'Cross Body Hammer Curl',
  ],
  // ── Legs day ────────────────────────────────────────────────
  'Hack Squat': [
    'Leg Press', 'Smith Machine Squat', 'Goblet Squat',
  ],
  'Leg Press': [
    'Hack Squat', 'Smith Machine Squat', 'Bulgarian Split Squat',
  ],
  'Leg Curl': [
    'Seated Leg Curl', 'Nordic Curl (Assisted)', 'Stability Ball Leg Curl',
  ],
  'Leg Extension': [
    'Spanish Squat', 'Assisted Sissy Squat', 'Split Squat',
  ],
  'Machine Glute Kickbacks': [
    'Cable Glute Kickback', 'Smith Machine Glute Kickback', 'Bulgarian Split Squat',
  ],
  'Standing Calf Raise': [
    'Seated Calf Raise', 'Leg Press Calf Raise', 'Smith Machine Calf Raise',
  ],

  // ── Free weights ────────────────────────────────────────────
  // Everything above was written for the machines-only beginner plan,
  // which left the barbell and dumbbell lifts — most of what the other
  // built-in plans are made of — with no swap button at all. A
  // substitute has to be the same movement at the same joint, not
  // merely the same muscle: the button exists for a taken machine or a
  // sore shoulder, and offering a curl in place of a row would be
  // worse than offering nothing.
  'Bench Press': [
    'Dumbbell Bench Press', 'Hammer Strength Machine Bench Press', 'Smith Machine Bench Press',
  ],
  'Incline Bench Press': [
    'Incline Dumbbell Press', 'Machine Incline Press', 'Smith Machine Incline Bench Press',
  ],
  'Overhead Press': [
    'Seated Dumbbell Shoulder Press', 'Machine Shoulder Press', 'Arnold Press',
  ],
  'Lateral Raise': [
    'Cable Lateral Raise', 'Machine Lateral Raise', 'Leaning Cable Lateral Raise',
  ],
  'Cable Fly': [
    'Pec Deck', 'Dumbbell Fly', 'Low-to-High Cable Fly',
  ],
  'Skull Crusher': [
    'Overhead Cable Triceps Extension', 'Triceps Pushdown', 'Close Grip Bench Press',
  ],
  'Pull-Up': [
    'Assisted Pull-Up Machine', 'Lat Pulldown', 'Inverted Row',
  ],
  'Barbell Row': [
    'Chest Supported Row Machine', 'Seated Cable Row', 'Single Arm Dumbbell Row',
  ],
  'Face Pull': [
    'Reverse Pec Deck', 'Rear Delt Cable Fly', 'Band Pull-Apart',
  ],
  'Barbell Curl': [
    'EZ Bar Curl', 'Seated Dumbbell Curl', 'Cable Curl',
  ],
  'Hammer Curl': [
    'Cable Hammer Curls', 'Rope Hammer Curl', 'Cross Body Hammer Curl',
  ],
  'Deadlift': [
    'Trap Bar Deadlift', 'Rack Pull', 'Romanian Deadlift',
  ],
  'Barbell Squat': [
    'Hack Squat', 'Leg Press', 'Goblet Squat',
  ],
  'Goblet Squat': [
    'Barbell Squat', 'Hack Squat', 'Bulgarian Split Squat',
  ],
  'Romanian Deadlift': [
    'Dumbbell Romanian Deadlift', 'Leg Curl', 'Good Morning',
  ],
  'Plank': [
    'Ab Wheel Rollout', 'Dead Bug', 'Hanging Knee Raise',
  ],
}

// ── Default Exercise Mapping (aliases → standard names) ───────
// Used to unify exercise variants for shared PR tracking.
// Keys are alias names, values are the Standard Name to group under.
// User can extend this via Settings → Import Mapping.
// RULE: merge ONLY name variants of the same movement on the SAME
// equipment. Machine / cable / dumbbell / barbell versions of a
// movement use very different loads and must NEVER share weights.
export const DEFAULT_EXERCISE_MAPPING = {
  // ── Triceps (pushdown = cable station by definition) ─────────
  'Cable Triceps Pushdown':           'Triceps Pushdown',
  'Rope Pushdown':                    'Triceps Pushdown',
  'Cable Pushdown':                   'Triceps Pushdown',
  'Tricep Pressdown':                 'Triceps Pushdown',
  'Triceps Pressdown':                'Triceps Pushdown',
  'V-Bar Pushdown':                   'Triceps Pushdown',
  'Straight Bar Pushdown':            'Triceps Pushdown',
  'Tricep Rope Pushdown':             'Triceps Pushdown',
  'Cable Overhead Triceps Extension': 'Overhead Triceps Extension',
  'Skull Crushers':                   'Skull Crusher',
  'Lying Barbell Triceps Extensions': 'Skull Crusher',
  'Cable Kickback':                   'Cable Triceps Kickback',
  // ── Chest ────────────────────────────────────────────────────
  'Barbell Bench Press':              'Bench Press',
  'Pec Deck Fly':                     'Pec Deck',
  'Machine Fly':                      'Pec Deck',
  'Machine Chest Fly (Pec Deck)':     'Pec Deck',
  'Cable Chest Fly (High-to-Low)':    'Cable Fly',
  'Dumbbell Incline Bench Press':     'Incline Dumbbell Press',
  // ── Back ─────────────────────────────────────────────────────
  'Supinated Lat Pulldown':           'Lat Pulldown',
  'Wide Grip Pulldown':               'Lat Pulldown',
  'Close Grip Pulldown':              'Lat Pulldown',
  'Cable Lat Pulldown':               'Lat Pulldown',
  'Wide Grip Seated Cable Row':       'Seated Cable Row',
  'Cable Row':                        'Seated Cable Row',
  'Barbell Bent Over Row':            'Barbell Row',
  'Straight Arm Cable Pulldown':      'Straight Arm Pulldown',
  'Unilateral Dumbbell Row':          'Dumbbell Row',
  // ── Shoulders (lateral/reverse fly convention = dumbbell) ────
  'Dumbbell Lateral Raise':           'Lateral Raise',
  'Side Raise':                       'Lateral Raise',
  'Dumbbell Reverse Fly':             'Reverse Fly',
  'Rear Delt Fly':                    'Reverse Fly',
  'Seated Dumbbell Overhead Press':   'Dumbbell Shoulder Press',
  'Dumbbell OHP':                     'Dumbbell Shoulder Press',
  // ── Biceps ───────────────────────────────────────────────────
  'Alternating Dumbbell Curl':        'Dumbbell Curl',
  'Dumbbell Concentration Curl':      'Concentration Curl',
  'Barbell Reverse Curl':             'Reverse Curl',
  // ── Legs ─────────────────────────────────────────────────────
  'Barbell Back Squat':               'Barbell Squat',
  'Dumbbell Romanian Deadlift (RDL)': 'Dumbbell Romanian Deadlift',
  'Machine Hip Abduction':            'Hip Abduction',
  'Machine Hip Adduction':            'Hip Adduction',
  'Calf Raise':                       'Standing Calf Raise',
  'Feet Elevated Smith Machine Calf Raise': 'Smith Machine Calf Raise',
  'Feet Elevated Dumbbell Calf Raise':'Dumbbell Calf Raise',
  'Barbell Hip Thrust':               'Hip Thrust',
  'Bulgarian Split Squat (Quad Bias)':'Bulgarian Split Squat',
  // ── Explosive / Plyometric ────────────────────────────────────
  'Jump Squat':                       'Squat Jump',
  'Plyometric Push-Up':               'Explosive Push-Up',
  'Clapping Push-Up':                 'Explosive Push-Up',
  'Jump Squat (Dumbbell)':            'Dumbbell Jump Squat',
  'Dumbbell Push-Press':              'Dumbbell Push Press',
}

// ── Swap targets, for every exercise the app knows ────────────
//
// The curated table above is hand-written and stops where its author
// stopped: it was built for the machines-only beginner plan, and for a
// long time that meant sixty-five of the ninety-seven exercises in the
// catalogue had no swap button at all. Nothing errored — the button
// simply was not drawn, which is a hard thing to notice until you are
// standing in front of a taken machine.
//
// So the curated list becomes an override rather than the whole answer.
// Anything it does not cover falls back to the exercise's own muscle
// group, which is where a real substitute lives anyway, and which has
// the advantage that every name offered is one the app already knows —
// with its own video, its own history and its own info card. Inventing
// three plausible-sounding names per exercise would have filled the
// table faster and left the app offering lifts it cannot say anything
// about.
//
// Within a group, siblings that share a movement word — curl, press,
// row, raise — come first, so "Dumbbell Curl" offers "Cable Curl"
// before it offers "Barbell Reverse Curl". Equipment words are ignored
// in that comparison for exactly the same reason: the machine being
// busy is usually why someone is looking.

// Words that describe the tool rather than the movement. Two lifts
// matching only on "cable" have nothing in common worth offering.
const EQUIPMENT_WORDS = new Set([
  'machine', 'cable', 'dumbbell', 'barbell', 'smith', 'seated', 'standing',
  'lying', 'single', 'arm', 'bar', 'trap', 'assisted', 'band', 'resistance',
  'rope', 'plate', 'kettlebell', 'body', 'weighted',
])

const movementWords = (name) => new Set(
  String(name).toLowerCase()
    .replace(/[^a-z ]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !EQUIPMENT_WORDS.has(w)),
)

const MAX_ALTERNATIVES = 3

const buildAlternatives = () => {
  // name → the other exercises in its muscle group, in catalogue order.
  const siblings = new Map()
  for (const group of Object.values(MUSCLE_GROUPS)) {
    const names = (group.exercises || []).map(e => e.name)
    for (const name of names) {
      siblings.set(name, names.filter(n => n !== name))
    }
  }

  const out = { ...CURATED_ALTERNATIVES }
  for (const [name, pool] of siblings) {
    if (out[name]?.length) continue          // a curated answer always wins
    if (!pool.length) continue               // a group of one has nothing to offer

    const mine = movementWords(name)
    const scored = pool.map((other, order) => {
      let shared = 0
      for (const w of movementWords(other)) if (mine.has(w)) shared++
      return { other, shared, order }
    })
    // Shared movement first, catalogue order to break ties — so the
    // list is the same on every device and every render.
    scored.sort((a, b) => (b.shared - a.shared) || (a.order - b.order))
    out[name] = scored.slice(0, MAX_ALTERNATIVES).map(s => s.other)
  }
  return out
}

/**
 * What the swap button offers, for any exercise.
 *
 * Curated entries where they exist, muscle-group siblings everywhere
 * else. Built once at module load: the catalogue never changes at
 * runtime, and the order has to be stable or the cycle would land
 * somewhere different each time it is pressed.
 */
export const EXERCISE_ALTERNATIVES = buildAlternatives()

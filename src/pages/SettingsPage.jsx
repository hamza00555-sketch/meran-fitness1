import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { ListGroup, ListRow, Num } from '../components/kit/index.jsx'
import { CalendarBlank, Repeat, Drop, Clock, Bell, Image, Export, Flame, Trophy, ChartBar, Medal, ShieldCheck } from '../components/kit/icons.js'
import { Wrench } from '@phosphor-icons/react'
import AssetPackSection, { PACK_LABELS } from '../components/AssetPackSection.jsx'
import RestLedgerPanel from '../components/RestLedgerPanel.jsx'
import DeloadSection from '../components/DeloadSection.jsx'
import DesignSwitch from '../components/DesignSwitch.jsx'
import { usePackState } from '../assets/pack.js'
import { APP_VERSION } from '../constants.js'
import { planTitle } from '../plan/title.js'
import { todayKey } from '../day.js'
import { DEFAULT_REP_TARGET, repTargetOf } from '../progression.js'
import { deloadState } from '../deload.js'
import { getUsers } from '../utils.js'
import { SubPage, Saved, Ar, CheckList, CheckRow } from './settings/parts.jsx'
import { HOME_TOPS, homeTopOf } from '../homeTop.js'
import AccountSection from './settings/AccountSection.jsx'
import PlanSection from './settings/PlanSection.jsx'
import RepsSection from './settings/RepsSection.jsx'
import PreferencesSection from './settings/PreferencesSection.jsx'
import NotificationsSection, { readNotifEnabled } from './settings/NotificationsSection.jsx'
import DataSection from './settings/DataSection.jsx'
import { ASSISTANT_LINK_ENABLED } from '../assistantLink/config.js'

// «الخصوصية › ربط المساعد» — only in a build that switches the link on
// (src/assistantLink/config.js), and loaded only when he opens it.
const PrivacyPages = ASSISTANT_LINK_ENABLED ? lazy(() => import('./settings/AssistantLinkSection.jsx')) : null

// ── Settings ──────────────────────────────────────────────────
//
// An inset-grouped root, iOS Settings style, whose rows push sub-pages
// (critique F44: twelve sections in one scroll buried the programme and
// the deload). The sub-pages are local state, not App pages: each draws
// its own back bar and App's «الإعدادات» bar steps aside while one is
// open (settings.css). `section` opens one directly — Home's deload
// chip can land on the deload page.

const TITLES = {
  account: 'الحساب والمستخدمون',
  plan:    'الخطة وعدد الأيام',
  reps:    'التكرارات',
  prefs:   'وقت التمرين ونوع الجيم',
  deload:  'الديلود',
  pack:    'حزمة الصور',
  notif:   'الإشعارات',
  data:    'البيانات والنسخ الاحتياطي',
  advanced: 'متقدم',
  home:    'أعلى الرئيسية',
  ...(ASSISTANT_LINK_ENABLED ? { privacy: 'الخصوصية', assistant: 'ربط المساعد' } : null),
}
// A page one level down: its back bar returns to its parent, not the root.
const PARENT = { assistant: 'privacy' }
const HOME_TOP_ICON = { streak: Flame, weights: Trophy, month: ChartBar, level: Medal }
// The back bar has room for a short name only.
const BAR_TITLES = { ...TITLES, account: 'الحساب', plan: 'الخطة', prefs: 'الوقت والجيم', data: 'البيانات' }

export default function SettingsPage({
  profile, onUpdateProfile, sessions, xp, unlockedAchievements, challengeState, photos,
  onImport, plan, onImportPlan, onClearPlan, onOpenPlanner, onOpenPlanView, exerciseMapping = {}, onImportMapping,
  recoveryCfg = {}, onUpdateRecovery, recovery = {}, changeCooldownLeft = 0, currentStreak = 0,
  repTarget = DEFAULT_REP_TARGET, onUpdateRepTarget, today = todayKey(), onStartDeload, onEndDeload,
  section: initialSection = null, homeTop = 'streak', onHomeTop,
}) {
  const [section, setSection] = useState(TITLES[initialSection] ? initialSection : null)
  const [came, setCame] = useState(null)   // 'push' | 'pop', for the slide direction
  const [saved, setSaved] = useState(false)
  const savedTimer = useRef(null)
  const rootScroll = useRef(0)
  const pack = usePackState()

  const update = (key, val) => {
    onUpdateProfile({ ...profile, [key]: val })
    setSaved(true)
    clearTimeout(savedTimer.current)
    savedTimer.current = setTimeout(() => setSaved(false), 1500)
  }

  const open = (id) => { if (!section) rootScroll.current = window.scrollY; setCame('push'); setSection(id) }
  const back = () => { setCame('pop'); setSection(PARENT[section] || null) }

  // A sub-page opens at its top; back lands where the root was left.
  useLayoutEffect(() => {
    if (!came) return
    window.scrollTo(0, section ? 0 : rootScroll.current)
  }, [section]) // eslint-disable-line react-hooks/exhaustive-deps

  if (section) {
    const body = {
      account: <AccountSection profile={profile} update={update} />,
      plan: (
        <PlanSection repTarget={repTarget} recoveryCfg={recoveryCfg} onUpdateRecovery={onUpdateRecovery}
          changeCooldownLeft={changeCooldownLeft} currentStreak={currentStreak}
          plan={plan} onImportPlan={onImportPlan} onClearPlan={onClearPlan} onOpenPlanner={onOpenPlanner} onOpenPlanView={onOpenPlanView}
          onImportMapping={onImportMapping} onImport={onImport} />
      ),
      reps: <RepsSection repTarget={repTarget} onUpdateRepTarget={onUpdateRepTarget} />,
      prefs: <PreferencesSection profile={profile} update={update} />,
      deload: <DeloadSection recoveryCfg={recoveryCfg} today={today} onStart={onStartDeload} onEnd={onEndDeload} />,
      pack: <AssetPackSection />,
      notif: <NotificationsSection profile={profile} />,
      data: (
        <DataSection sessions={sessions} xp={xp} profile={profile}
          unlockedAchievements={unlockedAchievements} challengeState={challengeState} photos={photos}
          exerciseMapping={exerciseMapping} onImport={onImport} onImportMapping={onImportMapping} />
      ),
      advanced: <RestLedgerPanel recovery={recovery} />,
      // What sits at the top of Home instead of the streak (src/homeTop.js).
      home: (
        <CheckList header="وش يطلع فوق في الرئيسية؟" footer="الأوزان والشهر يتقلبون لحالهم كل كم ثانية، والضغط عليهم يفتح التقدم.">
          {HOME_TOPS.map(t => (
            <CheckRow key={t.id} leading={HOME_TOP_ICON[t.id]} title={t.label} subtitle={t.line}
              checked={homeTopOf(homeTop) === t.id}
              onClick={() => { onHomeTop?.(t.id); setSaved(true); clearTimeout(savedTimer.current); savedTimer.current = setTimeout(() => setSaved(false), 1500) }} />
          ))}
        </CheckList>
      ),
      ...(PrivacyPages ? {
        privacy: <Suspense fallback={null}><PrivacyPages page="privacy" onOpenLink={() => open('assistant')} /></Suspense>,
        assistant: <Suspense fallback={null}><PrivacyPages page="assistant" sessions={sessions} /></Suspense>,
      } : null),
    }[section]
    return (
      <div className="st" data-sub={section}>
        <SubPage key={section} title={BAR_TITLES[section]} onBack={back}
          backLabel={PARENT[section] ? BAR_TITLES[PARENT[section]] : undefined} actions={<Saved show={saved} />}>
          {body}
        </SubPage>
      </div>
    )
  }

  // ── Root ──
  const users = getUsers()
  const freq = recoveryCfg.daysPerWeek
  const daysLabel = freq === 'custom' ? 'أيام مخصصة' : freq ? `${freq} أيام` : null
  const reps = repTargetOf(repTarget)
  const deload = deloadState(recoveryCfg, today)
  const packLabel = (PACK_LABELS[pack.phase] || PACK_LABELS.unknown).text

  return (
    <div className={came === 'pop' ? 'st st-pop' : 'st'}>
      {/* ── Design: new or the old one, same data ─────────── */}
      <div className="st-design">
        <DesignSwitch isNew={true} />
      </div>

      <ListGroup>
        <ListRow chevron onClick={() => open('account')}
          leading={<span className="st-avatar" aria-hidden="true">{(profile?.name || '؟')[0]}</span>}
          title={profile?.name || 'أضف اسمك'}
          subtitle={users.length > 1 ? <>{TITLES.account} · <Num>{users.length}</Num></> : TITLES.account} />
      </ListGroup>

      <ListGroup header="التدريب">
        <ListRow leading={CalendarBlank} title={TITLES.plan} chevron onClick={() => open('plan')}
          subtitle={<Ar>{[planTitle(plan?.planName), daysLabel].filter(Boolean).join(' · ')}</Ar>} />
        <ListRow leading={Repeat} title={TITLES.reps} chevron onClick={() => open('reps')}
          trailing={<Num>{`${reps.base}–${reps.top}`}</Num>} />
        <ListRow leading={Drop} title={TITLES.deload} chevron onClick={() => open('deload')}
          trailing={deload.active ? <Ar>{`اليوم ${deload.day} من ${deload.totalDays}`}</Ar> : null} />
        <ListRow leading={Clock} title={TITLES.prefs} chevron onClick={() => open('prefs')}
          trailing={profile?.workoutTime ? <span className="st-row-value">{profile.workoutTime}</span> : null} />
      </ListGroup>

      <ListGroup header="التطبيق">
        <ListRow leading={HOME_TOP_ICON[homeTopOf(homeTop)]} title={TITLES.home} chevron onClick={() => open('home')}
          trailing={<span className="st-row-value">{HOME_TOPS.find(t => t.id === homeTopOf(homeTop)).label}</span>} />
        <ListRow leading={Bell} title={TITLES.notif} chevron onClick={() => open('notif')}
          trailing={readNotifEnabled() ? 'شغّالة' : 'مطفّية'} />
        <ListRow leading={Image} title={TITLES.pack} chevron onClick={() => open('pack')}
          trailing={<span className="st-row-value">{packLabel}</span>} />
      </ListGroup>

      <ListGroup header="البيانات">
        <ListRow leading={Export} title={TITLES.data} chevron onClick={() => open('data')} />
        {PrivacyPages && <ListRow leading={ShieldCheck} title={TITLES.privacy} chevron onClick={() => open('privacy')} />}
        <ListRow leading={Wrench} title={TITLES.advanced} subtitle="سجل الراحة" chevron onClick={() => open('advanced')} />
      </ListGroup>

      <p className="st-version">مران · الإصدار <Num>{APP_VERSION}</Num></p>
    </div>
  )
}

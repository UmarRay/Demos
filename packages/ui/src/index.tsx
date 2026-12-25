import type { Lang, Role, Text } from '@sys/core'
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ActivityPage, OrderPage, Orders, Platform, Reports, SettingsPage, Suppliers, Team } from './admin'
import { CustomerQuote } from './customer'
import { AppContext, Button, Empty, Icon, Loaded, TextField, go, useAction, useApi, useApp, useRoute, type IconName, type Me, type RawCall, type ScreenId, type SystemUi } from './kit'
import { ROLE, addLabels } from './labels'
import { PrintOrder, PrintQuote } from './print'
import { Calendar, CustomerPage, Customers, QuotePage, Quotes, Today } from './sales'
import './styles.css'

export * from './booking'
export * from './kit'
export * from './labels'
export { Bars, SupplierOrders } from './admin'
export { Sheet } from './print'
export { CustomerForm, LineModal, StateBadge, TotalsBox, VisitForm, waLink, type LineDraft } from './sales'

const T = (ar: string, en: string): Text => ({ ar, en })
const DEMO_ROLES: Role[] = ['owner', 'sales', 'workshop', 'platform']

function DemoBar() {
  const { t, tx, ui, call, refresh, me, resetDemo } = useApp()
  const { busy, act } = useAction()
  const enter = (role: Role) => act(async () => { await call('auth.demo', { role }); await refresh(); go(role === 'platform' ? 'platform' : 'app') })
  return <nav className="demobar noprint" aria-label={t('التنقل بين الواجهات', 'Switch views')}><b>{t('نسخة تجريبية', 'Demo')}</b>
    <a href="#site-demo">{t('موقع الزبائن', 'Public site')}</a><a href="#q-demoquote">{t('عرض وصل لزبون', 'A customer’s quote')}</a>{ui.demoLinks?.map(l => <a key={l.hash} href={`#${l.hash}`}>{tx(l.label)}</a>)}
    {DEMO_ROLES.map(r => <button key={r} type="button" disabled={busy} aria-current={me.user?.role === r ? 'true' : undefined} onClick={() => enter(r)}>{tx(ROLE[r])}</button>)}
    {resetDemo && <button type="button" onClick={resetDemo}>{t('رجّع البيانات الأصلية', 'Reset data')}</button>}</nav>
}

function Start() {
  const { t, tx, ui, call, refresh, lang, setLang } = useApp()
  const { busy, act } = useAction()
  const enter = (role: Role) => act(async () => { await call('auth.demo', { role }); await refresh(); go(role === 'platform' ? 'platform' : 'app') })
  const doors: [Text, Text, () => void][] = [
    [T('موقع الزبائن', 'Public site'), T('حاسبة سعر فورية وحجز موعد قياس', 'Instant price and booking a visit'), () => go('site-demo')],
    [T('رابط عرض السعر', 'Quote link'), T('اللي بيوصل للزبون: خيارات وتوقيع ومتابعة', 'What the customer gets: options, signature, tracking'), () => go('q-demoquote')],
    ...(ui.demoLinks ?? []).map((l): [Text, Text, () => void] => [l.label, l.about, () => go(l.hash)]),
    [T('موظف المبيعات', 'Salesperson'), T('زبائن ومقاسات وعروض من الهاتف', 'Customers, measuring and quotes from a phone'), () => enter('sales')],
    [T('الأدمن', 'Admin'), T('أسعار وموردين وموظفين وتقارير', 'Prices, suppliers, team and reports'), () => enter('owner')],
    [T('الورشة', 'Workshop'), T('طلبات ومقاسات بلا أسعار', 'Orders and sizes without prices'), () => enter('workshop')],
    [T('إدارة المنصة', 'Platform'), T('كل الشركات المشتركة بالنظام', 'Every company on the system'), () => enter('platform')],
  ]
  return <main className="start"><header><h1>{tx(ui.brand)}</h1><p>{tx(ui.tagline)}</p><button type="button" className="lang" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
    <div className="doors">{doors.map(([a, b, f]) => <button key={a.en} type="button" disabled={busy} onClick={f}><b>{tx(a)}</b><span>{tx(b)}</span></button>)}</div>
    <p className="fine">{t('كل الأسماء والأسعار هون من اختراعنا.', 'All names and prices here are invented.')}</p></main>
}

function Login() {
  const { t, tx, ui, refresh } = useApp()
  const api = useApi()
  const { busy, act } = useAction()
  const [f, set] = useState({ email: '', password: '' })
  return <main className="login"><form onSubmit={e => { e.preventDefault(); void act(async () => { const u = await api('auth.login', f); await refresh(); go(u.role === 'platform' ? 'platform' : 'app') }) }}><h1>{tx(ui.brand)}</h1>
    <TextField label={t('الإيميل', 'Email')} type="email" dir="ltr" autoComplete="username" value={f.email} onChange={email => set({ ...f, email })} required /><TextField label={t('كلمة السر', 'Password')} type="password" dir="ltr" autoComplete="current-password" value={f.password} onChange={password => set({ ...f, password })} required />
    <Button type="submit" kind="main" disabled={busy}>{t('دخول', 'Sign in')}</Button></form></main>
}

function Shell({ route }: { route: string[] }) {
  const { t, tx, ui, me, lang, setLang, has, call, refresh } = useApp()
  const [more, setMore] = useState(false)
  const page = route[1] ?? 'today'
  useEffect(() => setMore(false), [route.join('-')]) // eslint-disable-line
  const platform = me.user!.role === 'platform'
  type Item = { id: string; label: Text; icon: IconName; on: boolean; also?: string }
  const items: Item[] = platform ? [] : [
    { id: 'today', label: T('اليوم', 'Today'), icon: 'home', on: true },
    { id: 'customers', label: T('الزبائن', 'Customers'), icon: 'people', on: has('sales'), also: 'customer' },
    { id: 'quotes', label: T('العروض', 'Quotes'), icon: 'quote', on: has('sales'), also: 'quote' },
    { id: 'calendar', label: T('المواعيد', 'Calendar'), icon: 'calendar', on: true },
    { id: 'orders', label: T('الطلبات', 'Orders'), icon: 'order', on: true, also: 'order' },
    ...ui.pages.map(p => ({ id: p.id, label: p.label, icon: p.icon, on: has(p.need) })),
    { id: 'suppliers', label: T('الموردين', 'Suppliers'), icon: 'truck', on: has('catalog') },
    { id: 'reports', label: T('التقارير', 'Reports'), icon: 'chart', on: has('reports') },
    { id: 'team', label: T('الموظفين', 'Team'), icon: 'user', on: has('admin') },
    { id: 'settings', label: T('الإعدادات', 'Settings'), icon: 'settings', on: has('admin') },
    { id: 'activity', label: T('السجل', 'Activity'), icon: 'log', on: has('admin') },
  ]
  for (const i of items) {
    const own = ui.screens?.[i.id as ScreenId]
    if (own === null) i.on = false
    else if (own) Object.assign(i, { label: own.label ?? i.label, icon: own.icon ?? i.icon })
  }
  const shown = items.filter(i => i.on)
  const extra = ui.pages.find(p => p.id === page && has(p.need))
  const allowed = platform || items.some(i => i.on && (i.id === page || i.also === page))
  const id = route[2]
  const own = Object.hasOwn(ui.screens ?? {}, page) ? ui.screens![page as ScreenId] : undefined
  const view: ReactNode = platform ? <Platform /> : !allowed ? <Empty>{t('ما عندك صلاحية لهالصفحة', 'You do not have access to this page')}</Empty> : extra ? <extra.Page /> : own ? <own.Page id={id} key={`${page} ${id}`} /> : {
    today: <Today />, customers: <Customers start={id} />, customer: <CustomerPage id={id} key={id} />, quotes: <Quotes />, quote: <QuotePage id={id} key={id} />, calendar: <Calendar />,
    orders: <Orders />, order: <OrderPage id={id} key={id} />, suppliers: <Suppliers />, reports: <Reports />, team: <Team />, settings: <SettingsPage />, activity: <ActivityPage />,
  }[page]
  const link = (i: Item) => <a key={i.id} href={`#app-${i.id}`} aria-current={page === i.id || page === i.also ? 'page' : undefined}><Icon name={i.icon} /><span>{tx(i.label)}</span></a>
  return <div className="shell"><aside className={`side ${more ? 'open' : ''}`}><p className="brand">{platform ? tx(ui.brand) : tx(me.company!.name)}</p><nav aria-label={t('الأقسام', 'Sections')}>{shown.map(link)}</nav>
    <div className="foot"><span>{me.user!.name}</span><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button><button type="button" onClick={async () => { await call('auth.logout'); await refresh(); go(me.demo ? 'start' : 'login') }}>{t('خروج', 'Sign out')}</button></div></aside>
    <div className="content">{view}</div>
    <nav className="tabs" aria-label={t('الأقسام الرئيسية', 'Main sections')}>{shown.slice(0, 4).map(link)}<button type="button" aria-expanded={more} onClick={() => setMore(!more)}><Icon name={more ? 'close' : 'more'} /><span>{t('المزيد', 'More')}</span></button></nav></div>
}

function Router() {
  const { me, ui } = useApp()
  const route = useRoute()
  const [view, a, b] = route
  if (view === 'q' && a) return ui.CustomerLink ? <ui.CustomerLink token={a} key={a} /> : <CustomerQuote token={a} key={a} />
  if (view === 'site' && a) return <ui.Site slug={a} key={a} />
  if (view === 'login') return <Login />
  if (me.user && view === 'print' && b && me.company) {
    const Own = Object.hasOwn(ui.prints ?? {}, a) ? ui.prints![a] : undefined
    return Own ? <Own id={b} /> : a === 'quote' ? <PrintQuote id={b} /> : <PrintOrder id={b} kind={a === 'invoice' ? 'invoice' : 'factory'} />
  }
  if (me.user && (view === 'app' || view === 'platform')) return <Shell route={route} />
  if (me.demo) return <Start />
  return me.user ? <Shell route={['app']} /> : <Login />
}

/** A popover, so it also shows above an open dialog. */
function Toast({ note }: { note: { text: string; bad?: boolean } | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = ref.current!; if (el.matches(':popover-open')) el.hidePopover(); if (note) el.showPopover() }, [note])
  return <div ref={ref} popover="manual" role="status" className={`toast ${note?.bad ? 'bad' : ''}`}>{note?.text}</div>
}

export interface Transport { call: RawCall; reset?: () => void; installed: boolean }
function App({ ui, transport }: { ui: SystemUi; transport: Transport }) {
  const [me, setMe] = useState<{ data?: Me; error?: unknown }>({})
  const [lang, pickLang] = useState<Lang>(() => { try { return localStorage.getItem('lang') === 'en' ? 'en' : 'ar' } catch { return 'ar' } })
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null)
  const timer = useRef(0)
  const refresh = useCallback(async () => { try { setMe({ data: (await transport.call('auth.me')) as Me }) } catch (error) { setMe({ error }) } }, [transport])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr' }, [lang])
  const toast = useCallback((text: string, bad?: boolean) => { clearTimeout(timer.current); setNote({ text, bad }); timer.current = window.setTimeout(() => setNote(null), bad ? 6000 : 3000) }, [])
  const value = useMemo(() => ({
    ui, call: transport.call, lang, setLang: (l: Lang) => { pickLang(l); try { localStorage.setItem('lang', l) } catch { /* private mode */ } },
    me: me.data ?? { demo: false, user: null, company: null }, refresh, toast, resetDemo: transport.reset, installed: transport.installed,
  }), [ui, transport, lang, me, refresh, toast])
  return <AppContext.Provider value={value}><Loaded from={{ data: me.data, error: me.error, reload: refresh }}>{() => <>{me.data!.demo && <DemoBar />}<Router /></>}</Loaded>
    <Toast note={note} /></AppContext.Provider>
}
export function mount(ui: SystemUi, transport: Transport) {
  if (ui.labels) addLabels(ui.labels)
  createRoot(document.getElementById('root')!).render(<StrictMode><App ui={ui} transport={transport} /></StrictMode>)
}

/** Talks to @sys/server. The session lives in an HttpOnly cookie. */
export const httpTransport = (): Transport => ({
  installed: true,
  async call(name, input) {
    const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input ?? {}) })
    const body = await r.json()
    if (!r.ok) throw Object.assign(new Error(body.error), { code: body.error, detail: body.detail })
    return body.data
  },
})

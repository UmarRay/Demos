import {
  can, currencyDigits, formatMoney, fromMinor, fromMm, toMinor, toMm, tx,
  type Client, type CoreMethods, type Lang, type Line, type Order, type Out, type Permission, type Quote, type Text, type Unit,
} from '@sys/core'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentType, type InputHTMLAttributes, type ReactNode } from 'react'

export type RawCall = (name: string, input?: unknown) => Promise<unknown>
export type Me = Out<CoreMethods['auth.me']>

/** What a system adds to the shared screens. */
export interface SystemUi {
  brand: Text
  tagline: Text
  LineEditor: ComponentType<{ value: unknown; onChange(input: unknown): void }>
  LinePicture: ComponentType<{ input: unknown; slug?: string }>
  /** The input a new line opens with. from: the quote it is added to, so it can start like the lines before it. */
  newInput(call: RawCall, from?: { customerId: string; lines: Line[] }): Promise<unknown>
  /** A larger drawing of one line, such as a floor plan with sizes. Staff see it on paper, customers on their quote page. */
  LineDrawing?: ComponentType<{ input: unknown; slug?: string; on: 'customer' | 'quote' | 'factory' }>
  /** Replaces wording on the shared screens, keyed by the shared English text: { Room: { ar: 'السيارة', en: 'Car' } } */
  words?: Record<string, Text>
  /** Extra screens in the staff app, shown to people with the permission, or with any one of several. */
  pages: { id: string; label: Text; icon: IconName; need: Permission | Permission[]; Page: ComponentType }[]
  /** Extra units, activity log actions and customer sources. */
  labels?: { units?: Record<string, Text>; actions?: Record<string, Text>; sources?: Record<string, Text> }
  /** The system's own block on shared pages. An order panel takes the place of the supplier orders section. */
  panels?: {
    quote?: ComponentType<{ quote: Quote; editable: boolean; onChanged(): void }>
    order?: ComponentType<{ order: Order; onChanged(): void }>
    customer?: ComponentType<{ token: string; onChanged(): void }>
  }
  /** Messages for error codes that only this system raises. */
  errors?: Record<string, Text>
  /** Adds a button to the order page that opens one of the system's own pages, as #app-<page>-<order id>. */
  orderLink?: { page: string; label: Text }
  Site: ComponentType<{ slug: string }>
  /** Standard staff screens this system replaces with its own, or leaves out with null. */
  screens?: Partial<Record<ScreenId, { label?: Text; icon?: IconName; Page: ComponentType<{ id: string }> } | null>>
  /** Replaces the page behind the link a customer receives. */
  CustomerLink?: ComponentType<{ token: string }>
  /** Print pages by kind, for links like #print-kind-id. */
  prints?: Record<string, ComponentType<{ id: string }>>
  /** Extra doors on the demo's start page and in its top bar. */
  demoLinks?: { label: Text; about: Text; hash: string }[]
}
/** Screens by their name in the address. 'customer', 'quote' and 'order' are the pages of one record. */
export type ScreenId = 'today' | 'customers' | 'customer' | 'quotes' | 'quote' | 'calendar' | 'orders' | 'order' | 'suppliers' | 'reports' | 'team' | 'settings' | 'activity'
interface AppState {
  ui: SystemUi; call: RawCall; lang: Lang; setLang(l: Lang): void; me: Me; refresh(): Promise<void>
  toast(text: string, bad?: boolean): void; resetDemo?: () => void
  /** False in the one-page demo, where links cannot be shared and printing is blocked. */
  installed: boolean
}
export const AppContext = createContext<AppState>(null as unknown as AppState)

const ERRORS: Record<string, Text> = {
  login: { ar: 'سجّل دخولك من جديد', en: 'Please sign in again' }, forbidden: { ar: 'ما عندك صلاحية لهالخطوة', en: 'You do not have access to this' },
  not_found: { ar: 'ما لقينا هالصفحة', en: 'Not found' }, invalid: { ar: 'في خانة ناقصة أو غلط، راجعها وجرّب مرة تانية', en: 'A field is missing or wrong. Check it and try again' },
  bad_login: { ar: 'الإيميل أو كلمة السر غلط', en: 'Wrong email or password' }, busy: { ar: 'هالموظف عنده موعد بنفس الوقت', en: 'This person already has a visit then' },
  stale: { ar: 'العرض تغيّر، حدّث الصفحة لتشوف آخر نسخة', en: 'This quote has changed. Reload to see the latest version' }, locked: { ar: 'هالعرض انحسم وما بيتعدل', en: 'This quote is closed and cannot change' },
  discount: { ar: 'الخصم أعلى من الحد المسموح إلك:', en: 'This discount is above your limit:' }, has_drafts: { ar: 'في بنود مسودة، كمّلها قبل الإرسال', en: 'Finish the draft lines before sending' },
  has_problems: { ar: 'في بنود ما بتنصنع بهالمقاس، عدّلها قبل الإرسال', en: 'Some lines cannot be made as entered. Fix them before sending' }, empty: { ar: 'ما في بنود لهالخطوة', en: 'There are no lines for this' },
  not_sent: { ar: 'ابعت العرض أول', en: 'Send the quote first' }, expired: { ar: 'خلصت مدة العرض', en: 'This quote has expired' }, exists: { ar: 'انعملت من قبل', en: 'Already done' },
  overpaid: { ar: 'المبلغ أكتر من الباقي', en: 'More than the balance' }, slot_gone: { ar: 'هالموعد انحجز، اختار وقت تاني', en: 'That time was just taken. Pick another' },
  need_signature: { ar: 'اكتب اسمك ووقّع', en: 'Add your name and signature' }, need_password: { ar: 'حط كلمة سر للموظف الجديد', en: 'A new person needs a password' },
  email_taken: { ar: 'الإيميل مستخدم', en: 'Email already in use' }, slug_taken: { ar: 'الرابط مستخدم', en: 'Link already in use' }, last_owner: { ar: 'لازم يضل مالك واحد على الأقل', en: 'At least one owner must stay' },
  undo_newer: { ar: 'تراجع أول عن التعديل الأحدث لنفس المنتج', en: 'Undo the newer change to this product first' }, slow_down: { ar: 'محاولات كتيرة، استنى دقيقة', en: 'Too many tries. Wait a minute' },
}
const NO_REPLY: Text = { ar: 'ما قدرنا نوصل للنظام، جرّب مرة تانية', en: 'Could not reach the system. Try again' }

export function useApp() {
  const app = useContext(AppContext)
  const { lang, me } = app
  const settings = me.company?.settings
  const words = app.ui.words ?? {}
  const own = (en: string) => (Object.hasOwn(words, en) ? words[en] : undefined)
  const t = (ar: string, en: string) => tx(own(en) ?? { ar, en }, lang)
  const say = (e: unknown) => {
    const { code, detail } = e as { code?: string; detail?: string }
    return tx(app.ui.errors?.[code ?? ''] ?? ERRORS[code ?? ''] ?? NO_REPLY, lang) + (code === 'discount' ? ` ${detail}%` : '')
  }
  return {
    ...app, t, say, settings, tx: (x?: Text) => tx((x && own(x.en)) ?? x, lang),
    money: (n: number, currency = settings?.currency ?? 'USD') => formatMoney(n, currency),
    has: (p: Permission | Permission[]) => !!me.user && [p].flat().some(x => can(me.user!.role, x)),
    date: (iso?: string) => iso ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso.length === 10 ? `${iso}T12:00` : iso)) : '',
  }
}
export function useApi<M = CoreMethods>() { return useContext(AppContext).call as unknown as Client<M> }

/** Loads one method and keeps the last answer on screen while it reloads. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: unknown }>({})
  const run = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++run.current
    try { const data = await load(); if (mine === run.current) set({ data }) } catch (error) { if (mine === run.current) set({ error }) }
  }, deps) // eslint-disable-line
  useEffect(() => { void reload(); return () => { run.current++ } }, [reload])
  return { ...state, reload, set: (data: T) => set({ data }) }
}
/** Runs a save once at a time and reports a failure in a toast. */
export function useAction() {
  const { toast, say } = useApp()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const act = async (fn: () => Promise<unknown>, done?: string) => {
    if (lock.current) return false
    lock.current = true; setBusy(true)
    try { await fn(); if (done) toast(done); return true } catch (e) { toast(say(e), true); return false } finally { lock.current = false; setBusy(false) }
  }
  return { busy, act }
}

// ---------- links: #view-part-part ----------
export const go = (hash: string) => { location.hash = hash }
export function useRoute() {
  const [hash, set] = useState(location.hash.slice(1))
  useEffect(() => {
    const on = () => { set(location.hash.slice(1)); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.split('-')
}
export const linkTo = (hash: string) => `${location.href.split('#')[0]}#${hash}`

// ---------- pieces ----------
const PATHS = {
  home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z', people: 'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2 20c0-4 3-6 6.500-6S15 16 15 20M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14c2.500.500 4 2.500 4 6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', quote: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7', order: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  window: 'M4 3h16v18H4zM12 3v18M4 12h16', fabric: 'M5 3c3 3-2 6 0 9s-1 6 0 9M12 3c3 3-2 6 0 9s-1 6 0 9M19 3c3 3-2 6 0 9s-1 6 0 9', options: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', truck: 'M2 6h12v10H2zM14 10h4l4 3v3h-8M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-5 4-7 8-7s8 2 8 7', settings: 'M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  log: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', more: 'M5 12h.010M12 12h.010M19 12h.010', check: 'M5 13l4 4L19 7',
}
/** A known name, or the path of a system's own icon on a 24 × 24 grid, which starts with a capital M. */
export type IconName = keyof typeof PATHS | `M${string}`
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name as keyof typeof PATHS] ?? name} /></svg>

export function Button({ kind = 'plain', small, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'plain' | 'quiet' | 'danger'; small?: boolean }) {
  return <button type="button" {...p} className={`btn ${kind} ${small ? 'small' : ''} ${className}`} />
}
export function Field({ label, hint, children, wide }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode; wide?: boolean }) {
  const id = useId()
  return <div className={`field ${wide ? 'wide' : ''}`}><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>
}
type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>
export const TextField = ({ label, value, onChange, hint, wide, ...p }: InputProps & { label: ReactNode; value: string; onChange(v: string): void; hint?: ReactNode; wide?: boolean }) =>
  <Field label={label} hint={hint} wide={wide}>{id => <input id={id} {...p} value={value} onChange={e => onChange(e.target.value)} />}</Field>
export const Area = ({ label, value, onChange, rows = 3 }: { label: ReactNode; value: string; onChange(v: string): void; rows?: number }) =>
  <Field label={label} wide>{id => <textarea id={id} rows={rows} value={value} onChange={e => onChange(e.target.value)} />}</Field>
export function Pick<V extends string>({ label, value, onChange, items, hint }: { label: ReactNode; value: V; onChange(v: V): void; items: { id: V; label: string }[]; hint?: ReactNode }) {
  return <Field label={label} hint={hint}>{id => <select id={id} value={value} onChange={e => onChange(e.target.value as V)}>{items.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}</select>}</Field>
}
export const Check = ({ label, value, onChange }: { label: ReactNode; value: boolean; onChange(v: boolean): void }) =>
  <label className="check"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} /><span>{label}</span></label>
/** The same name in both languages. */
export const TextPair = ({ label, value, onChange, area }: { label: string; value: Text; onChange(v: Text): void; area?: boolean }) => {
  const F = area ? Area : TextField
  return <><F label={`${label} (عربي)`} value={value.ar} onChange={ar => onChange({ ...value, ar })} /><F label={`${label} (English)`} value={value.en} onChange={en => onChange({ ...value, en })} /></>
}

export function parseNum(s: string) {
  const n = Number(s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.').replace(',', '.').trim() || 'x')
  return Number.isFinite(n) ? n : null
}
/** Keeps what the person types until it reads as a number, so "1." and an empty box are fine. */
export function NumberBox({ value, onChange, ...p }: InputProps & { value: number | null; onChange(n: number | null): void }) {
  const [text, set] = useState(value === null ? '' : String(value))
  useEffect(() => { if (parseNum(text) !== value) set(value === null ? '' : String(value)) }, [value]) // eslint-disable-line
  return <input inputMode="decimal" dir="ltr" {...p} value={text} onChange={e => { set(e.target.value); const n = parseNum(e.target.value); if (n !== null || e.target.value.trim() === '') onChange(n) }} />
}
export const NumField = ({ label, value, onChange, hint, suffix }: { label: ReactNode; value: number; onChange(n: number): void; hint?: ReactNode; suffix?: string }) =>
  <Field label={label} hint={hint}>{id => <span className="suffixed"><NumberBox id={id} value={value} onChange={n => onChange(n ?? 0)} />{suffix && <i>{suffix}</i>}</span>}</Field>
export function MoneyField({ label, value, onChange, currency, hint }: { label: ReactNode; value: number; onChange(n: number): void; currency?: string; hint?: ReactNode }) {
  const { settings } = useApp()
  const cur = currency ?? settings!.currency
  return <NumField label={label} hint={hint} suffix={cur} value={Number(fromMinor(value, cur).toFixed(currencyDigits(cur)))} onChange={n => onChange(toMinor(n, cur))} />
}
export const UNIT_NAMES: Record<Unit, Text> = { cm: { ar: 'سم', en: 'cm' }, m: { ar: 'م', en: 'm' }, mm: { ar: 'مم', en: 'mm' }, in: { ar: 'إنش', en: 'in' } }
export function LengthField({ label, value, onChange, unit, hint }: { label: ReactNode; value: number; onChange(mm: number): void; unit?: Unit; hint?: ReactNode }) {
  const { settings, tx } = useApp()
  const u = unit ?? settings!.unit
  return <NumField label={label} hint={hint} suffix={tx(UNIT_NAMES[u])} value={fromMm(value, u)} onChange={n => onChange(toMm(n, u))} />
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}>
    <header><h2>{title}</h2><button type="button" className="iconbtn" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
    <div className="body">{children}</div>
  </dialog>
}
export const Badge = ({ tone, children }: { tone: 'good' | 'warn' | 'bad' | 'info' | 'mute'; children: ReactNode }) => <span className={`badge ${tone}`}>{children}</span>
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>
export function Page({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return <main className="page"><header className="pagehead"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{actions && <div className="row">{actions}</div>}</header>{children}</main>
}
/** Shows loading and failure the same way on every screen. */
export function Loaded<T>({ from, children }: { from: { data?: T; error?: unknown; reload(): void }; children: (d: T) => ReactNode }) {
  const { say, t } = useApp()
  if (from.data !== undefined) return <>{children(from.data)}</>
  if (from.error) return <Empty action={<Button onClick={from.reload}>{t('جرّب مرة تانية', 'Try again')}</Button>}>{say(from.error)}</Empty>
  return <p className="loading" role="status">{t('عم يحمّل…', 'Loading…')}</p>
}
export function Rows<T>({ head, rows, cells, open, empty }: { head: string[]; rows: T[]; cells: (r: T) => ReactNode[]; open?: (r: T) => string; empty: ReactNode }) {
  if (!rows.length) return <>{empty}</>
  return <table className="rows"><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>
    {rows.map((r, i) => <tr key={i} className={open ? 'link' : ''} onClick={open && (e => { if (!(e.target as Element).closest('a,button,select,input')) go(open(r)) })}>
      {cells(r).map((c, n) => <td key={n} data-l={head[n]}>{n === 0 && open ? <a href={`#${open(r)}`}>{c}</a> : c}</td>)}
    </tr>)}
  </tbody></table>
}
export function CopyLink({ hash, label }: { hash: string; label: string }) {
  const { t, toast } = useApp()
  const link = linkTo(hash)
  return <Button onClick={() => navigator.clipboard.writeText(link).then(() => toast(t('انتسخ الرابط', 'Link copied')), () => toast(link))}>{label}</Button>
}

export function Signature({ onChange }: { onChange(png: string | undefined): void }) {
  const { t } = useApp()
  const ref = useRef<HTMLCanvasElement>(null)
  const pen = useRef<{ x: number; y: number } | null>(null)
  const [inked, setInked] = useState(false)
  const spot = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); return { x: ((e.clientX - b.left) * 600) / b.width, y: ((e.clientY - b.top) * 200) / b.height } }
  const clear = () => { ref.current!.getContext('2d')!.clearRect(0, 0, 600, 200); setInked(false); onChange(undefined) }
  return <div className="sign">
    <canvas ref={ref} width={600} height={200} aria-label={t('مكان التوقيع', 'Signature area')}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pen.current = spot(e) }}
      onPointerMove={e => {
        if (!pen.current) return
        const c = ref.current!.getContext('2d')!, p = spot(e)
        c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#2a1420'
        c.beginPath(); c.moveTo(pen.current.x, pen.current.y); c.lineTo(p.x, p.y); c.stroke()
        pen.current = p; if (!inked) setInked(true)
      }}
      onPointerUp={() => { pen.current = null; if (inked) onChange(ref.current!.toDataURL('image/png')) }} />
    <Button small kind="quiet" onClick={clear} disabled={!inked}>{t('امسح التوقيع', 'Clear signature')}</Button>
  </div>
}

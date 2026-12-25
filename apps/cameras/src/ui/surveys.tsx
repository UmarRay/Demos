import { randomId, type Customer } from '@sys/core'
import { Badge, Button, CustomerForm, Empty, Icon, Loaded, Modal, NumField, Page, Pick, Rows, TextField, go, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CameraMethods } from '../system'
import { budget, review, surveyLines } from '../system/build'
import type { Catalog } from '../system/catalog'
import { priceLine } from '../system/engine'
import type { Design } from '../system/survey'
import { TEMPLATES, suggest } from '../system/templates'
import { CommentsPanel, SharesPanel } from './collab'
import { useCatalog } from './data'
import { PlanEditor, type Change, type Doc, type Loaded as Data } from './editor'
import { InstallTab } from './install'
import { PhotosTab } from './photos'
import { PlanViewer } from './plan'

export function SurveysPage() {
  const [, , id, tab] = useRoute()
  const cat = useCatalog()
  if (!id || id === 'new') return <Surveys creating={id === 'new'} />
  return <Loaded from={cat}>{c => <SurveyPage key={id} id={id} tab={tab} cat={c} />}</Loaded>
}

function Surveys({ creating }: { creating: boolean }) {
  const { t, date, money, has } = useApp()
  const api = useApi<CameraMethods>()
  const list = useLoad(() => api('surveys.list', {}), [])
  const [q, setQ] = useState('')
  const [f, setF] = useState<'open' | 'install' | 'archived'>('open')
  const sales = has('sales')
  const names = { open: t('كل المعاينات', 'All surveys'), install: t('قيد التركيب', 'Being installed'), archived: t('الأرشيف', 'Archive') }
  return <Page title={t('المعاينات والمخططات', 'Surveys and plans')} sub={t('ارسم الموقع، حط الأجهزة، والكميات والسعر بيطلعوا لحالهم.', 'Draw the site and place the devices. Quantities and prices follow.')}
    actions={sales && <Button kind="main" onClick={() => go('app-surveys-new')}><Icon name="plus" />{t('معاينة جديدة', 'New survey')}</Button>}>
    <div className="filters"><input type="search" aria-label={t('بحث', 'Search')} placeholder={t('دوّر بالموقع أو الزبون', 'Search site or customer')} value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips">{(Object.keys(names) as (keyof typeof names)[]).map(k => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{names[k]}</button>)}</div></div>
    <Loaded from={list}>{all => <Rows rows={all.filter(v => (f === 'archived') === v.archived && (f !== 'install' || v.orderId) && `${v.name} ${v.customer} ${v.number} ${v.address}`.toLowerCase().includes(q.toLowerCase()))}
      head={[t('الموقع', 'Site'), t('الزبون', 'Customer'), t('الأجهزة', 'Devices'), ...(sales ? [t('الميزانية', 'Budget')] : []), t('التركيب', 'Installation'), t('آخر تعديل', 'Updated')]} open={v => `app-surveys-${v.id}`}
      cells={v => [<>{v.name}<small>{v.number}</small></>, v.customer, <>{v.devices}{v.comments > 0 && <> <Badge tone="warn">{`${t('ملاحظات', 'Notes')}: ${v.comments}`}</Badge></>}</>,
        ...(sales ? [v.high ? <span dir="ltr">{money(v.low)} – {money(v.high)}</span> : '–'] : []),
        v.orderId ? <Badge tone={v.live === v.devices ? 'good' : 'info'}>{t(`${v.live} من ${v.devices} شغّال`, `${v.live} of ${v.devices} working`)}</Badge> : v.quoted ? <Badge tone="mute">{t('عنده عرض', 'Quoted')}</Badge> : <Badge tone="mute">{t('معاينة', 'Survey')}</Badge>, date(v.updatedAt)]}
      empty={<Empty>{t('ما في معاينات هون', 'No surveys here')}</Empty>} />}</Loaded>
    {creating && <NewSurvey onClose={() => go('app-surveys')} copies={(list.data ?? []).map(v => ({ id: v.id, label: `${v.number} · ${v.name}` }))} />}
  </Page>
}

export function NewSurvey({ onClose, copies, customerId = '' }: { onClose(): void; copies: { id: string; label: string }[]; customerId?: string }) {
  const { t, tx, lang } = useApp()
  const api = useApi<CameraMethods>()
  const people = useLoad(() => api('customers.list', {}), [])
  const cat = useCatalog()
  const { busy, act } = useAction()
  const [adding, setAdding] = useState(false)
  const [f, set] = useState({ customerId, name: '', address: '', start: 'blank', scale: 1, copyOf: '' })
  const up = (p: Partial<typeof f>) => set({ ...f, ...p })
  if (adding) return <CustomerForm onClose={() => setAdding(false)} onSaved={(c: Customer) => { setAdding(false); up({ customerId: c.id, address: c.address }); void people.reload() }} />
  return <Modal title={t('معاينة جديدة', 'New survey')} onClose={onClose}><form onSubmit={e => { e.preventDefault(); void act(async () => {
    const design = f.start === 'blank' || f.start === 'copy' ? undefined : suggest(f.start, f.scale, cat.data!, { cameras: true, doors: true, alarm: true }, lang, randomId)
    const { id } = await api('surveys.create', { customerId: f.customerId, name: f.name, address: f.address, design, copyOf: f.start === 'copy' ? f.copyOf : undefined })
    go(`app-surveys-${id}`)
  }) }}>
    <div className="grid2"><Pick label={t('الزبون', 'Customer')} value={f.customerId} onChange={id => up({ customerId: id, address: f.address || (people.data?.find(c => c.id === id)?.address ?? '') })} items={[{ id: '', label: t('اختار', 'Choose') }, ...(people.data ?? []).map(c => ({ id: c.id, label: c.name }))]} />
      <div className="field"><span className="lbl">{t('مو بالقائمة؟', 'Not in the list?')}</span><Button onClick={() => setAdding(true)}>{t('زبون جديد', 'New customer')}</Button></div>
      <TextField label={t('اسم الموقع', 'Site name')} value={f.name} onChange={name => up({ name })} required maxLength={100} placeholder={t('الفرع الرئيسي', 'Main branch')} /><TextField label={t('العنوان', 'Address')} value={f.address} onChange={address => up({ address })} maxLength={200} /></div>
    <fieldset><legend>{t('من وين نبلّش؟', 'Start from')}</legend><div className="chips">{[{ id: 'blank', name: { ar: 'صفحة فاضية', en: 'A blank floor' } }, ...TEMPLATES, ...(copies.length ? [{ id: 'copy', name: { ar: 'نسخة عن معاينة', en: 'A copy of a survey' } }] : [])].map(x => <button key={x.id} type="button" aria-pressed={f.start === x.id} onClick={() => up({ start: x.id, copyOf: f.copyOf || (copies[0]?.id ?? '') })}>{tx(x.name)}</button>)}</div></fieldset>
    {f.start === 'copy' && <Pick label={t('أي معاينة؟', 'Which survey?')} value={f.copyOf} onChange={copyOf => up({ copyOf })} items={copies} />}
    {f.start !== 'copy' && f.start !== 'blank' && <NumField label={t('حجم المبنى مقارنة بالنموذج', 'Size compared with the sample building')} suffix="%" value={Math.round(f.scale * 100)} onChange={n => up({ scale: Math.min(4, Math.max(0.4, n / 100)) })} />}
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy || !f.customerId || !f.name.trim() || !cat.data}>{t('افتح المخطط', 'Open the plan')}</Button></footer></form></Modal>
}

// ---------- saving ----------
type SaveState = 'saved' | 'waiting' | 'offline' | 'stale' | 'invalid'
const draftKey = (id: string) => `natour-draft-${id}`
const keepDraft = (id: string, d: Doc | null) => { try { d ? localStorage.setItem(draftKey(id), JSON.stringify(d)) : localStorage.removeItem(draftKey(id)) } catch { /* no room: the server copy is still the main one */ } }
const readDraft = (id: string): Doc | null => { try { return JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null') } catch { return null } }

/**
 * The open design with undo, and a save a moment after each change. What has not reached the server yet
 * is also kept on this device, so losing the connection on site loses no work.
 */
function useDesign(data: Data) {
  const { survey: v } = data
  const api = useApi<CameraMethods>()
  const { floors, days, hours } = v
  const [doc, setDoc] = useState<Doc>(() => ({ name: v.name, address: v.address, design: { floors, days, hours } }))
  const [past, setPast] = useState<Doc[]>([])
  const [next, setNext] = useState<Doc[]>([])
  const [state, setState] = useState<SaveState>('saved')
  const [found, setFound] = useState(() => { const d = readDraft(v.id); return d && JSON.stringify(d) !== JSON.stringify(doc) ? d : null })
  const now = useRef(doc), kept = useRef(doc), rev = useRef(v.rev), stepAt = useRef(0), timer = useRef(0), running = useRef<Promise<boolean> | null>(null)
  const push = useCallback(async (): Promise<boolean> => {
    if (running.current) { await running.current; return now.current === kept.current ? true : push() }
    if (now.current === kept.current) return true
    const sent = now.current
    running.current = (async () => {
      try {
        rev.current = (await api('surveys.save', { id: v.id, rev: rev.current, name: sent.name, address: sent.address, design: sent.design })).rev
        kept.current = sent
        if (now.current === sent) { keepDraft(v.id, null); setState('saved') } else { clearTimeout(timer.current); timer.current = window.setTimeout(() => void push(), 800) }
        return true
      } catch (e) {
        const { code } = e as { code?: string }
        setState(code === 'survey_stale' ? 'stale' : code === 'invalid' ? 'invalid' : 'offline')
        if (!code) timer.current = window.setTimeout(() => void push(), 8000)
        return false
      } finally { running.current = null }
    })()
    return running.current
  }, []) // eslint-disable-line
  const put = (d: Doc) => {
    now.current = d; setDoc(d); setState(s => (s === 'stale' ? s : 'waiting')); keepDraft(v.id, d)
    clearTimeout(timer.current); timer.current = window.setTimeout(() => void push(), 800)
  }
  const change: Change = (x, step = 'own') => {
    const before = now.current
    const at = Date.now()
    if (step === 'own' || (step === 'merge' && at - stepAt.current > 600)) setPast(p => [...p.slice(-59), before])
    stepAt.current = step === 'merge' ? at : 0
    setNext([])
    put(typeof x === 'function' ? x(before) : x)
  }
  useEffect(() => () => { clearTimeout(timer.current); void push() }, []) // eslint-disable-line
  return {
    doc, state, change, flush: push, found,
    useFound: () => { change(found!); setFound(null) }, dropFound: () => { keepDraft(v.id, null); setFound(null) },
    undo: past.length ? () => { setNext([now.current, ...next]); put(past.at(-1)!); setPast(past.slice(0, -1)); stepAt.current = 0 } : undefined,
    redo: next.length ? () => { setPast([...past, now.current]); put(next[0]); setNext(next.slice(1)); stepAt.current = 0 } : undefined,
  }
}

const TABS = ['plan', 'budget', 'checks', 'photos', 'install', 'share'] as const
type Tab = (typeof TABS)[number]
function SurveyPage({ id, tab, cat }: { id: string; tab?: string; cat: Catalog }) {
  const api = useApi<CameraMethods>()
  const data = useLoad(() => api('surveys.get', { id }), [id])
  const [fresh, setFresh] = useState(0)
  return <Loaded from={data}>{d => <Open key={fresh} data={d} link={id} tab={(TABS as readonly string[]).includes(tab ?? '') ? (tab as Tab) : undefined} cat={cat} reload={data.reload} restart={async () => { await data.reload(); setFresh(n => n + 1) }} />}</Loaded>
}

function Open({ data, link, tab: wanted, cat, reload, restart }: { data: Data; link: string; tab?: Tab; cat: Catalog; reload(): Promise<void>; restart(): Promise<void> }) {
  const { t, has, date, money, toast } = useApp()
  const api = useApi<CameraMethods>()
  const { busy, act } = useAction()
  const sales = has('sales')
  const d = useDesign(data)
  const v = data.survey
  const [focus, setFocus] = useState<{ floorId?: string; deviceId?: string } | null>(null)
  const [renaming, setRenaming] = useState(false)
  const tab = wanted ?? (sales ? 'plan' : 'install')
  const findings = sales ? review(d.doc.design, cat) : []
  const open = data.comments.filter(c => !c.done).length
  const quote = data.quotes.at(-1)
  const locked = quote?.status === 'approved'
  const makeQuote = () => act(async () => { if (!(await d.flush())) throw Object.assign(new Error(), { code: 'unsaved' }); const { quoteId } = await api('surveys.quote', { id: v.id, fresh: locked }); go(`app-quote-${quoteId}`) })
  const names: Record<Tab, string> = { plan: t('المخطط', 'Plan'), budget: t('الكميات والميزانية', 'Quantities and budget'), checks: t('الفحص', 'Checks'), photos: t('الصور', 'Photos'), install: t('التركيب', 'Installation'), share: t('ملاحظات ومشاركة', 'Notes and sharing') }
  const count: Partial<Record<Tab, number>> = { checks: findings.length, photos: data.photos.length, share: open }
  const show = (floorId?: string, deviceId?: string) => { setFocus({ floorId, deviceId }); go(`app-surveys-${link}-plan`) }
  return <Page title={d.doc.name} sub={<>{v.number} · {sales ? <a href={`#app-customer-${data.customer.id}`}>{data.customer.name}</a> : data.customer.name} · {d.doc.address}</>} actions={<>
    {sales && <SaveNote state={d.state} />}
    {sales && <Button onClick={() => setRenaming(true)}>{t('الاسم والأرشفة', 'Rename or archive')}</Button>}
    <Button onClick={async () => { await d.flush(); go(`print-survey-${v.id}`) }}>{t('التقرير', 'Report')}</Button>
    {data.orderId && <Button onClick={() => go(`app-order-${data.orderId}`)}>{t('الطلب', 'Order')}</Button>}
    {sales && <Button kind="main" disabled={busy} onClick={makeQuote}>{locked ? t('عرض إضافي', 'Another quote') : quote ? t(`حدّث العرض ${quote.number}`, `Update quote ${quote.number}`) : t('اعمل عرض سعر', 'Make a quote')}</Button>}</>}>
    {v.archived && <div className="notice"><p>{t('هالمعاينة بالأرشيف، وروابط الضيوف موقوفة.', 'This survey is archived and its guest links are off.')}</p></div>}
    {d.state === 'stale' && <div className="notice"><p>{t('حدا تاني عدّل هالمخطط وإنت فاتحه. تعديلاتك محفوظة عهالجهاز.', 'Someone else changed this plan while you had it open. Your changes are kept on this device.')}</p><Button small onClick={restart}>{t('افتح آخر نسخة', 'Open the latest version')}</Button></div>}
    {d.state === 'invalid' && <div className="notice"><p>{t('في قيمة غلط بالمخطط وما انحفظ. تراجع عن آخر تعديل.', 'Something on the plan is not valid, so it was not saved. Undo the last change.')}</p><Button small disabled={!d.undo} onClick={d.undo}>{t('تراجع', 'Undo')}</Button></div>}
    {d.found && sales && d.state !== 'stale' && <div className="notice"><p>{t('لقينا تعديلات عهالجهاز ما وصلت للسيرفر.', 'This device has changes that never reached the server.')}</p><div className="row"><Button small onClick={d.useFound}>{t('استعملها', 'Use them')}</Button><Button small onClick={d.dropFound}>{t('امحيها', 'Discard them')}</Button></div></div>}
    <nav className="chips surveytabs" aria-label={t('أقسام المعاينة', 'Survey sections')}>{TABS.filter(k => sales || (k !== 'budget' && k !== 'checks')).map(k => <a key={k} href={`#app-surveys-${link}-${k}`} aria-current={k === tab ? 'page' : undefined}>{names[k]}{!!count[k] && <b>{count[k]}</b>}</a>)}</nav>
    {tab === 'plan' && (sales ? <PlanEditor data={data} cat={cat} doc={d.doc} change={d.change} undo={d.undo} redo={d.redo} focus={focus} reloadImages={async () => { await d.flush(); await reload() }}
      onComment={(floorId, x, y, text) => act(async () => { await d.flush(); await api('surveys.comment', { id: v.id, floorId, x, y, text }); await reload() }, t('انحفظت الملاحظة', 'Note saved'))} />
      : <section className="panel"><PlanViewer floors={v.floors} images={data.images} cat={cat} comments={data.comments} /></section>)}
    {tab === 'budget' && sales && <BudgetTab design={d.doc.design} cat={cat} change={d.change} />}
    {tab === 'checks' && sales && <section className="panel"><h2>{t('شو ممكن ما يزبط', 'What may not work')}</h2>{findings.length ? <ul className="feed findings">{findings.map((f, i) => <li key={i}><Badge tone={f.tone}>{f.tone === 'bad' ? t('لازم يتصلح', 'Must fix') : t('انتبه', 'Look again')}</Badge><Text2 x={f.text} />{f.floorId && <Button small onClick={() => show(f.floorId, f.deviceId)}>{t('ورجيني', 'Show')}</Button>}</li>)}</ul> : <Empty>{t('كل شي تمام: التغطية والكابلات والتسجيل والطاقة.', 'All good: coverage, cables, recording and power.')}</Empty>}
      <p className="muted">{t('الفحص مساعدة، ومعايير التغطية بتتغير من صفحة «الكابلات والأجور».', 'These checks are a guide. The coverage levels are set on the “Cables and rates” page.')}</p></section>}
    {tab === 'photos' && <PhotosTab data={data} floors={sales ? d.doc.design.floors : v.floors} before={d.flush} reload={reload} />}
    {tab === 'install' && <InstallTab data={data} cat={cat} floors={sales ? d.doc.design.floors : v.floors} before={d.flush} reload={reload} />}
    {tab === 'share' && <div className="split"><CommentsPanel data={data} floors={v.floors} reload={reload} onShow={sales ? f => show(f) : undefined} />{sales && <SharesPanel data={data} reload={reload} />}</div>}
    {sales && data.quotes.length > 0 && tab === 'budget' && <section className="panel"><h2>{t('عروض هالموقع', 'Quotes for this site')}</h2><ul className="feed">{data.quotes.map(q => <li key={q.id}><div><a href={`#app-quote-${q.id}`}>{q.number}</a><small>{t('نسخة', 'Version')} {q.n}</small></div></li>)}</ul></section>}
    {renaming && <Modal title={t('الاسم والأرشفة', 'Rename or archive')} onClose={() => setRenaming(false)}><TextField label={t('اسم الموقع', 'Site name')} value={d.doc.name} maxLength={100} onChange={name => d.change(x => ({ ...x, name }), 'merge')} /><TextField label={t('العنوان', 'Address')} value={d.doc.address} maxLength={200} onChange={address => d.change(x => ({ ...x, address }), 'merge')} />
      <footer className="row between"><Button kind="danger" disabled={busy} onClick={() => act(async () => { await d.flush(); await api('surveys.archive', { id: v.id, archived: !v.archived }); setRenaming(false); await reload() })}>{v.archived ? t('رجّعها من الأرشيف', 'Take out of the archive') : t('انقلها للأرشيف', 'Move to the archive')}</Button><Button kind="main" disabled={!d.doc.name.trim()} onClick={() => setRenaming(false)}>{t('تمام', 'Done')}</Button></footer></Modal>}
    <p className="fine">{t('آخر حفظ', 'Last saved by')} {v.updatedBy} · {date(v.updatedAt)}</p>
  </Page>
}
const Text2 = ({ x }: { x: { ar: string; en: string } }) => { const { tx } = useApp(); return <div>{tx(x)}</div> }
function SaveNote({ state }: { state: SaveState }) {
  const { t } = useApp()
  const [tone, text] = { saved: ['good', t('محفوظ', 'Saved')], waiting: ['mute', t('عم يحفظ…', 'Saving…')], offline: ['warn', t('ما في اتصال، محفوظ عهالجهاز', 'No connection, kept on this device')], stale: ['bad', t('ما انحفظ', 'Not saved')], invalid: ['bad', t('ما انحفظ', 'Not saved')] }[state] as ['good', string]
  return <span role="status"><Badge tone={tone}>{text}</Badge></span>
}

export function BudgetTab({ design, cat, change }: { design: Design; cat: Catalog; change?: Change }) {
  const { t, tx, money, has } = useApp()
  const b = budget(design, cat)
  const lines = surveyLines(design, cat).map(l => ({ ...l, calc: priceLine(cat, l.input) }))
  const set = (p: Partial<Design>) => change?.(d => ({ ...d, design: { ...d.design, ...p } }))
  if (!lines.length) return <section className="panel"><Empty>{t('حط أول جهاز عالمخطط وبتطلع الكميات هون.', 'Place the first device on the plan and quantities appear here.')}</Empty></section>
  return <><div className="kpis"><div><strong dir="ltr">{money(b.low)} – {money(b.high)}</strong><span>{t('المدى المتوقع قبل الضريبة', 'Expected range before tax')}</span></div><div><strong>{money(b.total)}</strong><span>{t('المحسوب من الكتالوج', 'Calculated from the catalog')}</span></div>
    {b.optional > 0 && <div><strong>{money(b.optional)}</strong><span>{t('أجهزة اختيارية', 'Optional devices')}</span></div>}<div><strong>{b.hours}</strong><span>{t('ساعات عمل', 'Hours of labour')}</span></div>{has('costs') && <div><strong>{b.total ? Math.round(((b.total - b.cost) / b.total) * 100) : 0}%</strong><span>{t(`ربح ${money(b.total - b.cost)}`, `Margin, ${money(b.total - b.cost)}`)}</span></div>}</div>
    <div className="builder"><section className="panel"><h2>{t('جدول الكميات', 'Bill of materials')}</h2><Rows rows={lines} head={[t('البند', 'Item'), t('الطابق', 'Floor'), t('العدد', 'Qty'), t('السعر', 'Price')]} empty={null}
      cells={l => [<><b>{tx(l.calc.title)}</b>{l.status === 'optional' && <> <Badge tone="mute">{t('اختياري', 'Optional')}</Badge></>}<small>{l.note}</small>{l.calc.problems.map((p, i) => <small key={i} className="problem">{tx(p)}</small>)}</>, l.room, l.input.type === 'cable' ? `${Math.ceil(l.input.length / 1000)} ${t('م', 'm')}` : l.qty, money(l.calc.unitPrice * l.qty)]} /></section>
      <aside className="panel sticky"><h2>{t('من شو مكوّن السعر', 'What makes up the price')}</h2><dl className="totals"><dt>{t('أجهزة وملحقات', 'Equipment')}</dt><dd>{money(b.equipment)}</dd><dt>{t('كابلات', 'Cable')}</dt><dd>{money(b.cable)}</dd><dt>{t('تركيب وبرمجة', 'Labour')}</dt><dd>{money(b.labour)}</dd></dl>
        <h2>{t('التسجيل', 'Recording')}</h2><NumField label={t('كم يوم ينحفظ', 'Days kept')} value={design.days} onChange={n => set({ days: Math.min(365, Math.max(1, Math.round(n))) })} /><NumField label={t('ساعات التسجيل باليوم', 'Hours recorded a day')} value={design.hours} onChange={n => set({ hours: Math.min(24, Math.max(1, n)) })} />
        <p className="muted">{t('الأقراص بتنحسب تلقائياً حسب الكاميرات والمدة. الموجود عند الزبون من قبل ما بينحسب.', 'Disks follow from the cameras and the days kept. Equipment already on site is left out.')}</p></aside></div></>
}

import { addDays, dayOf, randomId, type Order, type Quote, type Text } from '@sys/core'
import { Area, Badge, Button, Check, Icon, Loaded, Modal, NumField, Pick, TextField, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { WeddingMethods } from '../system'
import { EVENT_KINDS, type WeddingEvent } from '../system/catalog'
import { designInput, packagePieces } from '../system/engine'
import type { PlanRow } from '../system/engine'
import type { LineInput } from '../system/input'
import { smallImage } from './images'
import { StemArt } from './art'
import { useCatalog } from './line'

const T = (ar: string, en: string): Text => ({ ar, en })
export const KIND: Record<WeddingEvent['kind'], Text> = { wedding: T('عرس', 'Wedding'), engagement: T('خطوبة', 'Engagement'), henna: T('حنّة', 'Henna night'), corporate: T('مناسبة شركة', 'Company event'), shop: T('طلب من المتجر', 'Shop order'), other: T('مناسبة تانية', 'Other event') }
export const Palette = ({ colors }: { colors: string[] }) => <span className="palette">{colors.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
/** Arabic counts days in four forms. */
export const daysAr = (n: number) => (n === 1 ? 'يوم' : n === 2 ? 'يومين' : n > 2 && n < 11 ? `${n} أيام` : `${n} يوم`)
/** Whole days from today, so that a countdown does not depend on the hour. */
export const daysTo = (iso: string) => Math.round((new Date(`${iso}T12:00`).getTime() - new Date(`${dayOf(new Date())}T12:00`).getTime()) / 864e5)
export function useCountdown() {
  const { t } = useApp()
  return (iso: string) => { const n = daysTo(iso); return n > 1 ? t(`باقي ${daysAr(n)}`, `${n} days to go`) : n === 1 ? t('بكرا', 'Tomorrow') : n === 0 ? t('اليوم', 'Today') : t('خلص', 'Past') }
}

export function PaletteEditor({ value, onChange }: { value: string[]; onChange(v: string[]): void }) {
  const { t } = useApp()
  return <div className="field wide"><span className="lbl">{t('ألوان الحفل', 'Event colours')}</span><div className="row">{value.map((c, i) => <span key={i} className="swatch"><input type="color" aria-label={`${t('لون', 'Colour')} ${i + 1}`} value={c} onChange={e => onChange(value.map((x, k) => (k === i ? e.target.value : x)))} /><button type="button" aria-label={`${t('شيل اللون', 'Remove colour')} ${i + 1}`} onClick={() => onChange(value.filter((_, k) => k !== i))}><Icon name="close" /></button></span>)}
    {value.length < 8 && <Button small onClick={() => onChange([...value, '#f3bfb8'])}><Icon name="plus" />{t('لون', 'Colour')}</Button>}</div></div>
}
export function ImagesEditor({ value, onChange, max, label }: { value: string[]; onChange(v: string[]): void; max: number; label: string }) {
  const { t, toast } = useApp()
  const [busy, setBusy] = useState(false)
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try { onChange([...value, ...await Promise.all([...files].slice(0, max - value.length).map(f => smallImage(f)))]) } catch { toast(t('هالملف مو صورة منقدر نقراها. جرّب JPG أو PNG.', 'That file is not a picture we can read. Try JPG or PNG.'), true) }
    setBusy(false)
  }
  return <div className="field wide"><span className="lbl">{label}</span><div className="board2">{value.map((src, i) => <figure key={i}><img src={src} alt={`${label} ${i + 1}`} /><button type="button" aria-label={`${t('شيل الصورة', 'Remove picture')} ${i + 1}`} onClick={() => onChange(value.filter((_, k) => k !== i))}><Icon name="close" /></button></figure>)}
    {value.length < max && <label className="addimg"><input type="file" accept="image/*" multiple={max - value.length > 1} disabled={busy} onChange={e => { void add(e.target.files); e.target.value = '' }} /><Icon name="upload" /><span>{busy ? t('عم تنضاف…', 'Adding…') : t('ضيف صور', 'Add pictures')}</span></label>}</div></div>
}

function PlanTable({ plan, currency }: { plan: PlanRow[]; currency: string }) {
  const { t, tx, money, date } = useApp()
  const today = dayOf(new Date())
  return <ul className="plan">{plan.map((p, i) => <li key={i} className={p.paid >= p.amount ? 'paid' : ''}><div><b>{tx(p.name)}</b><small>{i === 0 ? t('عند التوقيع', 'On signing') : p.due ? date(p.due) : t('التاريخ بعد تحديد الحفل', 'Dated once the event is set')}</small></div><strong>{money(p.amount, currency)}</strong>
    {p.paid >= p.amount ? <Badge tone="good">{t('اندفعت', 'Paid')}</Badge> : p.paid > 0 ? <Badge tone="warn">{t(`وصل ${money(p.paid, currency)}`, `${money(p.paid, currency)} received`)}</Badge> : i > 0 && p.due && p.due < today ? <Badge tone="bad">{t('متأخرة', 'Late')}</Badge> : <Badge tone="mute">{t('لسا', 'To come')}</Badge>}</li>)}</ul>
}
const Facts = ({ e }: { e: WeddingEvent }) => {
  const { t, tx, date } = useApp()
  const left = useCountdown()
  return <div className="eventfacts"><div><strong>{e.date ? date(e.date) : t('بلا تاريخ', 'No date yet')}</strong><small>{e.date ? `${e.time} · ${left(e.date)}` : t('حدده من تعديل الحفل', 'Set it with Edit event')}</small></div><div><strong>{tx(KIND[e.kind])}</strong><small>{e.venue || t('المكان لسا ما تحدد', 'Venue not set')}</small></div>{e.guests > 0 && <div><strong>{e.guests}</strong><small>{t('ضيف', 'guests')}</small></div>}{e.palette.length > 0 && <Palette colors={e.palette} />}</div>
}
const Board = ({ e }: { e: { images: string[] } }) => e.images.length ? <div className="board2">{e.images.map((src, i) => <figure key={i}><img src={src} alt="" /></figure>)}</div> : null

function EventForm({ value, locked, onSaved, onClose }: { value: WeddingEvent; locked: boolean; onSaved(): void; onClose(): void }) {
  const { t, tx } = useApp()
  const api = useApi<WeddingMethods>()
  const { busy, act } = useAction()
  const [f, set] = useState(value)
  const up = (p: Partial<WeddingEvent>) => set({ ...f, ...p })
  const save = () => { const { kind, date, time, venue, guests, style, palette, images, timeline, tasks, later } = f; return act(async () => { await api('events.save', { quoteId: value.id, kind, date, time, venue, guests, style, palette, images, timeline: [...timeline].sort((a, b) => order(a.time) - order(b.time)), tasks, later }); onSaved() }, t('انحفظ', 'Saved')) }
  const order = (hhmm: string) => { const h = Number(hhmm.slice(0, 2)); return (h < 6 ? h + 24 : h) * 60 + Number(hhmm.slice(3)) } // the small hours close the night, they do not open the day
  return <Modal wide title={t('تفاصيل الحفل', 'Event details')} onClose={onClose}><form onSubmit={e => { e.preventDefault(); void save() }}>
    <div className="grid2"><Pick label={t('المناسبة', 'Occasion')} value={f.kind} onChange={kind => up({ kind })} items={EVENT_KINDS.map(id => ({ id, label: tx(KIND[id]) }))} /><TextField label={t('التاريخ', 'Date')} type="date" value={f.date} onChange={date => up({ date })} /><TextField label={t('الساعة', 'Time')} type="time" value={f.time} onChange={time => up({ time: time || '19:00' })} />
      <TextField label={t('المكان', 'Venue')} value={f.venue} onChange={venue => up({ venue })} maxLength={200} /><NumField label={t('عدد الضيوف', 'Guests')} value={f.guests} onChange={n => up({ guests: Math.max(0, Math.round(n)) })} /><Area label={t('الستايل والملاحظات', 'Style and notes')} value={f.style} onChange={style => up({ style })} rows={2} />
      <PaletteEditor value={f.palette} onChange={palette => up({ palette })} /><ImagesEditor max={8} label={t('لوحة الإلهام، بيشوفها الزبون', 'Inspiration board, shown to the customer')} value={f.images} onChange={images => up({ images })} /></div>
    <h3>{t('برنامج اليوم', 'Schedule of the day')}</h3>{f.timeline.map(x => { const ch = (p: object) => up({ timeline: f.timeline.map(y => (y.id === x.id ? { ...y, ...p } : y)) }); return <div key={x.id} className="steprow"><input type="time" aria-label={t('الساعة', 'Time')} value={x.time} required onChange={e => ch({ time: e.target.value })} /><input aria-label={t('شو بيصير', 'What happens')} placeholder={t('شو بيصير', 'What happens')} value={x.what} required maxLength={200} onChange={e => ch({ what: e.target.value })} /><input aria-label={t('مين المسؤول', 'Who')} placeholder={t('مين المسؤول', 'Who')} value={x.who} maxLength={200} onChange={e => ch({ who: e.target.value })} /><Check label={t('الزبون بيشوفها', 'Customer sees it')} value={x.shared} onChange={shared => ch({ shared })} /><Button small kind="danger" onClick={() => up({ timeline: f.timeline.filter(y => y.id !== x.id) })}>{t('شيل', 'Remove')}</Button></div> })}
    <Button small onClick={() => up({ timeline: [...f.timeline, { id: randomId(), time: f.timeline.at(-1)?.time ?? '12:00', what: '', who: '', shared: false }] })}><Icon name="plus" />{t('خطوة', 'Step')}</Button>
    <h3>{t('المهام قبل الحفل', 'Tasks before the event')}</h3>{f.tasks.map(x => { const ch = (p: object) => up({ tasks: f.tasks.map(y => (y.id === x.id ? { ...y, ...p } : y)) }); return <div key={x.id} className="steprow task"><input type="date" aria-label={t('لازم تخلص', 'Due')} value={x.due} onChange={e => ch({ due: e.target.value })} /><input aria-label={t('المهمة', 'Task')} value={x.text} required maxLength={200} onChange={e => ch({ text: e.target.value })} /><Button small kind="danger" onClick={() => up({ tasks: f.tasks.filter(y => y.id !== x.id) })}>{t('شيل', 'Remove')}</Button></div> })}
    <Button small onClick={() => up({ tasks: [...f.tasks, { id: randomId(), text: '', due: f.date ? dayOf(addDays(new Date(`${f.date}T12:00`), -7)) : '', done: false }] })}><Icon name="plus" />{t('مهمة', 'Task')}</Button>
    <h3>{t('الدفعات بعد الدفعة الأولى', 'Payments after the deposit')}</h3>{locked ? <p className="muted">{t('الزبون وقّع على هالدفعات، فما بتتغير.', 'The customer signed these payments, so they do not change.')}</p> : <LaterEditor value={f.later} onChange={later => up({ later })} />}
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
export function LaterEditor({ value, onChange }: { value: WeddingEvent['later']; onChange(v: WeddingEvent['later']): void }) {
  const { t } = useApp()
  return <>{value.map((x, i) => { const ch = (p: object) => onChange(value.map((y, k) => (k === i ? { ...y, ...p } : y))); const last = i === value.length - 1
    return <div key={i} className="grid2 chrow"><TextField label={t('الاسم بالعربي', 'Arabic name')} value={x.name.ar} onChange={ar => ch({ name: { ...x.name, ar } })} /><TextField label={t('الاسم بالإنكليزي', 'English name')} dir="ltr" value={x.name.en} onChange={en => ch({ name: { ...x.name, en } })} />{last ? <div className="field"><span className="lbl">{t('قديش', 'Amount')}</span><p>{t('كل الباقي', 'Everything that is left')}</p></div> : <NumField label={t('من الباقي', 'Of what is left')} suffix="%" value={x.pct} onChange={pct => ch({ pct })} />}<NumField label={t('قبل الحفل', 'Before the event')} suffix={t('يوم', 'days')} value={x.days} onChange={n => ch({ days: Math.max(0, Math.round(n)) })} /><Button small kind="danger" onClick={() => onChange(value.filter((_, k) => k !== i))}>{t('شيل', 'Remove')}</Button></div> })}
    {value.length < 6 && <Button small onClick={() => onChange([...value, { name: T('دفعة', 'Payment'), pct: 50, days: 14 }])}><Icon name="plus" />{t('دفعة', 'Payment')}</Button>}</>
}

function useEvent(quoteId: string, key: unknown) {
  const api = useApi<WeddingMethods>()
  return useLoad(() => api('events.get', { quoteId }), [quoteId, key])
}
const Warnings = ({ list }: { list: { text: Text }[] }) => { const { tx } = useApp(); return list.length ? <ul className="warnings">{list.map((w, i) => <li key={i}>{tx(w.text)}</li>)}</ul> : null }

/** On a quote: the event, what could go wrong with it, and changes to all lines at once. */
export function QuotePanel({ quote, editable, onChanged }: { quote: Quote; editable: boolean; onChanged(): void }) {
  const { t, tx } = useApp()
  const api = useApi<WeddingMethods>()
  const v = quote.versions.at(-1)!
  const data = useEvent(quote.id, JSON.stringify(v.lines.map(l => [l.id, l.qty, l.status, l.input])) + v.status)
  const cat = useCatalog()
  const { busy, act } = useAction()
  const [edit, setEdit] = useState(false)
  const [tool, setTool] = useState<{ kind: 'package' | 'adjust'; id: string; guests: number; pct: number } | null>(null)
  const saveLines = (lines: { id: string; room: string; qty: number; status: typeof v.lines[number]['status']; note: string; input: unknown }[]) =>
    act(async () => { await api('quotes.save', { id: quote.id, n: v.n, lines, note: v.note, discount: v.discount, reprice: false }); setTool(null); onChanged(); await data.reload() }, t('انحفظ', 'Saved'))
  const now = v.lines.map(({ calc: _, ...l }) => l)
  const ROOM = { personal: t('باقات شخصية', 'Personal flowers'), ceremony: t('المراسم', 'Ceremony'), reception: t('الاستقبال', 'Reception') }
  return <Loaded from={data}>{({ event: e, warnings, plan }) => <section className="panel"><div className="row between"><h2>{t('الحفل', 'The event')}</h2><Button small onClick={() => setEdit(true)}>{t('تعديل الحفل', 'Edit event')}</Button></div>
    <Facts e={e} />{e.style && <p>{e.style}</p>}<Board e={e} />
    <Warnings list={warnings} />
    <details><summary>{t('جدول الدفعات', 'Payment schedule')}</summary><PlanTable plan={plan} currency={v.rules.currency} /></details>
    {editable && cat.data && <div className="row">{cat.data.packages.some(p => p.active) && <Button small onClick={() => setTool({ kind: 'package', id: cat.data!.packages.find(p => p.active)!.id, guests: e.guests || 100, pct: 0 })}>{t('ضيف باكيج كامل', 'Add a whole package')}</Button>}
      {now.some(l => ['design', 'rental'].includes((l.input as LineInput).type)) && <Button small onClick={() => setTool({ kind: 'adjust', id: '', guests: 0, pct: 0 })}>{t('عدّل كل الأسعار بنسبة', 'Change all prices by a percentage')}</Button>}</div>}
    {edit && <EventForm value={e} locked={v.status === 'approved'} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void data.reload(); onChanged() }} />}
    {tool?.kind === 'package' && cat.data && <Modal title={t('ضيف باكيج كامل', 'Add a whole package')} onClose={() => setTool(null)}><div className="grid2"><Pick label={t('الباكيج', 'Package')} value={tool.id} onChange={id => setTool({ ...tool, id })} items={cat.data.packages.filter(p => p.active).map(p => ({ id: p.id, label: tx(p.name) }))} /><NumField label={t('عدد الضيوف', 'Guests')} value={tool.guests} onChange={n => setTool({ ...tool, guests: Math.max(0, Math.round(n)) })} /></div>
      {(() => { const c = cat.data!, items = packagePieces(c.packages.find(p => p.id === tool.id)!, tool.guests, c.rules)
        const nameOf = (x: (typeof items)[number]) => tx((x.kind === 'design' ? c.designs : c.rentals).find(y => y.id === x.itemId)?.name)
        return <><ul className="feed">{items.map((x, i) => <li key={i}><b>{x.qty}</b><div>{nameOf(x)}</div></li>)}</ul><footer className="row end"><Button kind="main" disabled={busy || !items.length} onClick={() => saveLines([...now, ...items.map(x => {
          const d = x.kind === 'design' ? c.designs.find(y => y.id === x.itemId) : undefined
          return { id: randomId(), room: d ? ROOM[d.section] : t('التأجير', 'Rentals'), qty: x.qty, status: 'included' as const, note: '', input: d ? designInput(d.id) : { type: 'rental', rentalId: x.itemId, adjust: 0 } }
        })])}>{t('ضيفه على العرض', 'Add to the quote')}</Button></footer></> })()}</Modal>}
    {tool?.kind === 'adjust' && <Modal title={t('عدّل كل الأسعار بنسبة', 'Change all prices by a percentage')} onClose={() => setTool(null)}><NumField label={t('النسبة (بالناقص للتنزيل)', 'Percent (negative to lower)')} suffix="%" hint={t('بتتطبق على كل التصاميم والتأجير مكان أي تعديل قديم. البنود المتغيرة بتتسعر بأسعار اليوم.', 'Applies to every design and rental in place of any earlier change. Changed lines take today’s prices.')} value={tool.pct} onChange={pct => setTool({ ...tool, pct })} />
      <footer className="row end"><Button kind="main" disabled={busy || Math.abs(tool.pct) > (cat.data?.rules.maxAdjust ?? 0)} onClick={() => saveLines(now.map(l => (['design', 'rental'].includes((l.input as LineInput).type) ? { ...l, input: { ...(l.input as object), adjust: tool.pct } } : l)))}>{t('طبّق', 'Apply')}</Button></footer></Modal>}
  </section>}</Loaded>
}

/** On an order: everything the workshop needs for the day. Buying happens for all events together, on its own page. */
export function OrderPanel({ order, onChanged }: { order: Order; onChanged(): void }) {
  const { t, tx, has, date } = useApp()
  const api = useApi<WeddingMethods>()
  const data = useEvent(order.quoteId, order.stage)
  const cat = useCatalog()
  const { busy, act } = useAction()
  const [edit, setEdit] = useState(false)
  const [back, setBack] = useState<Record<string, number> | null>(null)
  const stems = new Map<string, { label: Text; unit: string; qty: number }>()
  for (const l of order.lines) for (const m of l.calc.materials) { const x = stems.get(m.ref ?? '') ?? { label: m.label, unit: m.unit, qty: 0 }; x.qty += m.qty * l.qty; stems.set(m.ref ?? '', x) }
  return <Loaded from={data}>{({ event: e, warnings, rentals, out, plan }) => <>
    <section className="panel"><div className="row between"><h2>{t('الحفل', 'The event')}</h2><div className="row"><a className="btn plain small" href={`#print-event-${order.id}`}>{t('ورقة اليوم', 'Day sheet')}</a>{has('sales') && <Button small onClick={() => setEdit(true)}>{t('تعديل الحفل', 'Edit event')}</Button>}</div></div>
      <Facts e={e} />{e.style && <p>{e.style}</p>}<Board e={e} /><Warnings list={warnings} />
      {e.timeline.length > 0 && <Timeline rows={e.timeline} />}</section>
    {e.tasks.length > 0 && <section className="panel"><h2>{t('المهام', 'Tasks')}</h2>{e.tasks.map(x => <label key={x.id} className="check taskline"><input type="checkbox" checked={x.done} disabled={busy} onChange={ev => { const done = ev.target.checked; void act(async () => { await api('events.task', { quoteId: e.id, taskId: x.id, done }); await data.reload() }) }} /><span className={x.done ? 'struck' : ''}>{x.text}</span>{x.due && <small className={!x.done && x.due < dayOf(new Date()) ? 'problem' : ''}>{date(x.due)}</small>}</label>)}</section>}
    {has('sales') && plan.length > 0 && <section className="panel"><h2>{t('جدول الدفعات', 'Payment schedule')}</h2><PlanTable plan={plan} currency={order.currency} /></section>}
    {stems.size > 0 && has('orders') && <section className="panel"><div className="row between"><h2>{t('الورد والمواد', 'Flowers and materials')}</h2><a className="btn plain small" href="#app-buying">{t('قائمة الشراء', 'Shopping list')}</a></div>
      <ul className="stems">{[...stems].map(([ref, x]) => { const g = cat.data?.ingredients.find(y => y.id === ref); return <li key={ref}>{g && <StemArt look={g.look} hex={g.hex} />}<b>{Math.round(x.qty * 10) / 10}</b><span>{tx(x.label)}</span></li> })}</ul><p className="muted">{t('الكميات صافية بالقطع. قائمة الشراء بتزيد التلف وبتقرّب للربطات.', 'Net quantities in the pieces. The shopping list adds waste and rounds up to whole bunches.')}</p></section>}
    {rentals.length > 0 && <section className="panel"><h2>{t('القطع المؤجرة', 'Rented pieces')}</h2>{out && <p>{t('بتطلع', 'Out')} {date(out.from)} · {t('بترجع', 'back')} {date(out.to)}</p>}<ul className="feed">{rentals.map(r => <li key={r.id}><b>{r.qty}</b><div>{tx(r.name)}</div></li>)}</ul>
      {e.returned ? <p><Badge tone="good">{t('رجعت', 'Returned')}</Badge> {e.returned.by} · {date(e.returned.at)}{e.returned.broken.map(b => ` · ${t('انكسر', 'broken')} ${b.qty} ${tx(rentals.find(r => r.id === b.rentalId)?.name)}`)}</p>
        : has('orders') && <Button small onClick={() => setBack({})}>{t('سجّل الرجعة', 'Record the return')}</Button>}</section>}
    {edit && <EventForm value={e} locked onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void data.reload(); onChanged() }} />}
    {back && <Modal title={t('رجعة القطع', 'Pieces returned')} onClose={() => setBack(null)}><p>{t('اكتب المكسور أو الناقص من كل قطعة. رح ينزل من المخزون.', 'Enter what came back broken or missing. It is taken out of stock.')}</p><div className="grid2">{rentals.map(r => <NumField key={r.id} label={`${tx(r.name)} (${r.qty})`} value={back[r.id] ?? 0} onChange={n => setBack({ ...back, [r.id]: Math.min(r.qty, Math.max(0, Math.round(n))) })} />)}</div>
      <footer className="row end"><Button kind="main" disabled={busy} onClick={() => act(async () => { await api('rentals.return', { quoteId: e.id, broken: Object.entries(back).map(([rentalId, qty]) => ({ rentalId, qty })) }); setBack(null); await data.reload() }, t('تسجلت الرجعة', 'Return recorded'))}>{t('كله رجع، سجّل', 'All back, record it')}</Button></footer></Modal>}
  </>}</Loaded>
}
export const Timeline = ({ rows }: { rows: { time: string; what: string; who?: string }[] }) => <ol className="timeline">{rows.map((x, i) => <li key={i}><b dir="ltr">{x.time}</b><div>{x.what}{x.who && <small>{x.who}</small>}</div></li>)}</ol>

/** On the customer's link: their day, their board and their payments. */
export function CustomerPanel({ token, onChanged }: { token: string; onChanged(): void }) {
  const { t, tx, date } = useApp()
  const api = useApi<WeddingMethods>()
  const data = useLoad(() => api('site.event', { token }), [token])
  const { busy, act } = useAction()
  const left = useCountdown()
  return <Loaded from={data}>{({ event: e, plan, currency, canPay }) => <>
    {e && <section><h2>{tx(KIND[e.kind])}</h2>
      <div className="eventfacts">{e.date && <div><strong>{date(e.date)}</strong><small>{e.time} · {left(e.date)}</small></div>}{e.venue && <div><strong>{e.venue}</strong><small>{t('المكان', 'Venue')}</small></div>}{e.guests > 0 && <div><strong>{e.guests}</strong><small>{t('ضيف', 'guests')}</small></div>}</div>
      {e.palette.length > 0 && <div className="bigpalette">{e.palette.map((c, i) => <i key={i} style={{ background: c }} />)}</div>}{e.style && <p>{e.style}</p>}
      {e.images.length > 0 && <div className="board2">{e.images.map((src, i) => <figure key={i}><img src={src} alt={`${t('صورة إلهام', 'Inspiration')} ${i + 1}`} /></figure>)}</div>}
      {e.timeline.length > 0 && <><h3>{t('برنامج اليوم', 'Your day')}</h3><Timeline rows={e.timeline} /></>}</section>}
    <section><h2>{t('جدول الدفعات', 'Payment schedule')}</h2><PlanTable plan={plan} currency={currency} />
      {canPay && <><Button kind="main" disabled={busy} onClick={() => act(async () => { await api('site.payNext', { token }); await data.reload(); onChanged() }, t('تسجلت الدفعة التجريبية', 'Demo payment recorded'))}>{t('ادفع الدفعة الجاية', 'Pay the next instalment')}</Button><p className="muted">{t('دفع تجريبي: ما في بطاقة ولا مبلغ حقيقي.', 'Demo payment: no card and no real money.')}</p></>}</section>
  </>}</Loaded>
}

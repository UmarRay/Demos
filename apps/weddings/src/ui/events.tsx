import { addDays, dayOf, type Text } from '@sys/core'
import { Badge, Button, Empty, Icon, Loaded, Modal, MoneyField, NumField, ORDER, PO, Page, QUOTE, Rows, Sheet, UNIT_OF, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { WeddingMethods } from '../system'
import type { Buy } from '../system/catalog'
import { useCatalog } from './line'
import { KIND, Palette, Timeline, useCountdown } from './panels'
import { StemArt } from './art'

const noon = (iso: string) => new Date(`${iso}T12:00`)
/** Months as "2026-06"; whole days at noon, so daylight saving never moves a date. */
const shift = (month: string, n: number) => { const d = noon(`${month}-01`); d.setMonth(d.getMonth() + n); return dayOf(d).slice(0, 7) }

export function EventsPage() {
  const { t, tx, money, lang } = useApp()
  const api = useApi<WeddingMethods>()
  const today = dayOf(new Date())
  const [month, setMonth] = useState(today.slice(0, 7))
  const from = `${month}-01`, to = dayOf(addDays(noon(`${shift(month, 1)}-01`), -1))
  const data = useLoad(() => api('events.list', { from, to }), [month])
  const left = useCountdown()
  const start = 6 // the week opens on Saturday
  const lead = (noon(from).getDay() - start + 7) % 7
  const days = Array.from({ length: Number(to.slice(8)) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const name = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', o).format(d)
  const open = (e: { id: string; orderId: string | null }) => (e.orderId ? `app-order-${e.orderId}` : `app-quote-${e.id}`)
  return <Page title={t('الحفلات', 'Events')} actions={<div className="row monthnav"><Button onClick={() => setMonth(shift(month, -1))}>{t('الشهر السابق', 'Previous')}</Button><strong>{name(noon(from), { month: 'long', year: 'numeric' })}</strong><Button onClick={() => setMonth(shift(month, 1))}>{t('الشهر الجاي', 'Next')}</Button></div>}>
    <Loaded from={data}>{d => <>
      <div className="month"><div className="names" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <span key={i}>{name(addDays(noon('2026-01-03'), i), { weekday: 'short' })}</span>)}</div>
        <div className="days">{Array.from({ length: lead }, (_, i) => <span key={i} className="pad" />)}{days.map(day => { const on = d.events.filter(e => e.date === day), off = d.blocked.includes(day), full = d.full.includes(day)
          return <section key={day} className={`${off ? 'closed' : ''} ${on.length ? 'has' : ''}`} aria-current={day === today ? 'date' : undefined}><h3>{Number(day.slice(8))}<small>{off ? t('مسكّر', 'Closed') : full ? t('مليان', 'Full') : ''}</small></h3>
            {on.map(e => <a key={e.id} href={`#${open(e)}`} className={e.orderId ? 'sure' : 'maybe'}><b>{e.customer}</b><small>{e.time} · {tx(KIND[e.kind])}</small></a>)}</section> })}</div></div>
      <section className="panel"><h2>{t('حفلات هالشهر', 'Events this month')}</h2><Rows head={[t('الزبون', 'Customer'), t('التاريخ', 'Date'), t('المكان', 'Venue'), t('الألوان', 'Colours'), t('الحالة', 'Status'), ...(d.events.some(e => e.total !== null) ? [t('المجموع', 'Total')] : [])]} rows={d.events} open={open} empty={<Empty>{t('ما في حفلات بهالشهر.', 'No events this month.')}</Empty>}
        cells={e => [<>{e.customer}<small>{e.number} · {tx(KIND[e.kind])}</small></>, <>{name(noon(e.date), { weekday: 'short', day: 'numeric', month: 'short' })} <span dir="ltr">{e.time}</span><small>{left(e.date)}</small></>, <>{e.venue || '–'}{e.guests > 0 && <small>{t(`${e.guests} ضيف`, `${e.guests} guests`)}</small>}</>, <Palette colors={e.palette} />,
          <>{e.stage ? <Badge tone="good">{tx(ORDER[e.stage])}</Badge> : <Badge tone={QUOTE[e.state][1]}>{tx(QUOTE[e.state][0])}</Badge>}{e.late > 0 && <small className="problem">{t(`${e.late} مهام متأخرة`, `${e.late} late tasks`)}</small>}</>, ...(e.total !== null ? [money(e.total, e.currency)] : [])]} /></section></>}</Loaded>
  </Page>
}

type BuyRow = Buy & { supplier: string; phone: string }
export function BuyingPage() {
  const { t, tx, money, date, has, settings } = useApp()
  const api = useApi<WeddingMethods>()
  const { busy, act } = useAction()
  const today = dayOf(new Date())
  const [range, setRange] = useState({ from: today, to: dayOf(addDays(new Date(), 60)) })
  const needs = useLoad(() => api('buy.needs', range), [range.from, range.to])
  const buys = useLoad(() => api('buy.list', {}), [])
  const cat = useCatalog()
  const [open, setOpen] = useState<BuyRow | null>(null)
  const costs = has('costs')
  const both = async () => { await Promise.all([needs.reload(), buys.reload()]) }
  const make = (supplierId?: string) => act(async () => { await api('buy.create', { ...range, supplierId }); await both() }, t('انعملت الطلبيات كمسودة', 'Draft orders made'))
  const set = (b: BuyRow, status: Buy['status']) => act(async () => { await api('buy.update', { id: b.id, status, items: b.items.map(({ ref, packs, paid }) => ({ ref, packs, paid })) }); setOpen(null); await both() }, t('انحفظ', 'Saved'))
  return <Page title={t('شراء الورد', 'Flower buying')} sub={t('كل الحفلات المؤكدة بقائمة وحدة، مع التلف ومقرّبة للربطات.', 'All confirmed events in one list, waste included and rounded up to whole bunches.')}>
    <section className="panel"><div className="row between"><h2>{t('لسا لازم ينشرى', 'Still to buy')}</h2><div className="row"><label className="inline">{t('من', 'From')} <input type="date" value={range.from} onChange={e => e.target.value && setRange({ ...range, from: e.target.value })} /></label><label className="inline">{t('إلى', 'to')} <input type="date" value={range.to} onChange={e => e.target.value && setRange({ ...range, to: e.target.value })} /></label></div></div>
      <Loaded from={needs}>{groups => groups.length ? <>{groups.map(g => <div key={g.supplierId} className="buygroup"><div className="row between"><h3>{g.supplier} <small className={g.orderBy <= today ? 'problem' : ''}>{t('اطلب قبل', 'Order by')} {date(g.orderBy)} · {t('يوصل', 'arrives')} {date(g.needBy)}</small></h3><Button small disabled={busy} onClick={() => make(g.supplierId)}>{t('اعمل طلبية', 'Make an order')}</Button></div>
        <ul className="stock">{g.items.map(n => { const i = cat.data?.ingredients.find(x => x.id === n.ref); return <li key={n.ref}>{i && <StemArt look={i.look} hex={i.hex} />}<div><b>{tx(n.label)}</b><small>{n.events.map(e => `${e.order} (${e.qty})`).join(t('، ', ', '))}</small></div><strong>{t(`${n.packs} × ${n.pack}`, `${n.packs} × ${n.pack}`)}<small>{t('الحاجة', 'needs')} {n.need} {tx(UNIT_OF[n.unit])}</small></strong>{costs && <strong>{money(n.est)}</strong>}</li> })}</ul></div>)}
        <Button kind="main" disabled={busy} onClick={() => make()}>{t('اعمل طلبية لكل مورد', 'Make one order per supplier')}</Button></> : <Empty>{t('كل شي لازم لهالفترة مطلوب.', 'Everything for this period is ordered.')}</Empty>}</Loaded></section>
    <section className="panel"><h2>{t('الطلبيات', 'Orders to suppliers')}</h2><Loaded from={buys}>{list => <Rows head={[t('الرقم', 'Number'), t('المورد', 'Supplier'), t('يوصل قبل', 'Needed by'), t('الحالة', 'Status'), ...(costs ? [t('تقديري', 'Estimate')] : []), '']} rows={list} empty={<Empty>{t('ما في طلبيات لسا.', 'No orders yet.')}</Empty>}
      cells={b => [b.number, b.supplier, date(b.needBy), <Badge tone={PO[b.status][1]}>{tx(PO[b.status][0])}</Badge>, ...(costs ? [money(b.items.reduce((n, i) => n + i.est, 0))] : []), <Button small onClick={() => setOpen(b)}>{t('افتح', 'Open')}</Button>]} />}</Loaded></section>
    {open && <Modal wide title={`${open.number} · ${open.supplier}`} onClose={() => setOpen(null)}><p><Badge tone={PO[open.status][1]}>{tx(PO[open.status][0])}</Badge> {t('يوصل قبل', 'Needed by')} {date(open.needBy)} {open.phone && <span dir="ltr" style={{ whiteSpace: 'nowrap' }}>{open.phone}</span>}</p>
      {open.items.map(i => { const ch = (p: object) => setOpen({ ...open, items: open.items.map(x => (x.ref === i.ref ? { ...x, ...p } : x)) }); return <div key={i.ref} className="grid2 chrow"><div className="field"><b>{tx(i.label)}</b><small>{t('بالربطة', 'per pack')} {i.pack} {tx(UNIT_OF[i.unit])}</small></div>{open.status === 'draft' ? <NumField label={t('عدد الربطات', 'Packs')} value={i.packs} onChange={n => ch({ packs: Math.max(1, Math.round(n)) })} /> : <div className="field"><span className="lbl">{t('عدد الربطات', 'Packs')}</span><b>{i.packs}</b></div>}
        {costs && open.status !== 'draft' && (i.paid === null ? <div className="field"><span className="lbl">{t('بفاتورة المورد', 'On the supplier’s invoice')}</span><Button small onClick={() => ch({ paid: i.est })}>{t('سجّل السعر الحقيقي', 'Enter the real price')}</Button></div> : <MoneyField label={t('بفاتورة المورد', 'On the supplier’s invoice')} currency={settings!.currency} value={i.paid} onChange={n => ch({ paid: Math.max(0, n) })} />)}</div> })}
      <footer className="row end"><a className="btn plain" href={`#print-buy-${open.id}`}>{t('ورقة الطلبية', 'Order sheet')}</a>{open.status === 'draft' && <Button kind="danger" disabled={busy} onClick={() => act(async () => { await api('buy.delete', { id: open.id }); setOpen(null); await both() }, t('انحذفت المسودة', 'Draft deleted'))}>{t('احذف المسودة', 'Delete draft')}</Button>}
        <Button disabled={busy} onClick={() => set(open, open.status)}>{t('حفظ', 'Save')}</Button>{open.status !== 'received' && <Button kind="main" disabled={busy} onClick={() => set(open, open.status === 'draft' ? 'ordered' : 'received')}>{open.status === 'draft' ? t('انبعتت للمورد', 'Mark as ordered') : t('وصلت', 'Mark as received')}</Button>}</footer></Modal>}
  </Page>
}

export function ProfitPage() {
  const { t, money, date } = useApp()
  const api = useApi<WeddingMethods>()
  const data = useLoad(() => api('profit.list', {}), [])
  return <Page title={t('ربح الحفلات', 'Profit by event')} sub={t('المخطط وقت العرض مقابل الحقيقي بعد فواتير الموردين.', 'Planned at quote time against the real result once supplier invoices are in.')}><section className="panel"><Loaded from={data}>{rows => <Rows head={[t('الحفل', 'Event'), t('التاريخ', 'Date'), t('البيع بلا ضريبة', 'Net sale'), t('كلفة الورد', 'Flower cost'), t('الربح المخطط', 'Planned profit'), t('الربح الحقيقي', 'Real profit')]} rows={rows} open={r => `app-order-${r.id}`} empty={<Empty>{t('أول ما ينوافق على عرض بيطلع ربحه هون.', 'Once a quote is approved its profit shows here.')}</Empty>}
    cells={r => [<>{r.customer}<small>{r.number}</small></>, r.date ? date(r.date) : '–', money(r.net, r.currency), <>{money(r.real, r.currency)}<small>{t('المخطط', 'planned')} {money(r.flowers, r.currency)}</small><small>{r.known ? t(`${r.known} من ${r.parts} أصناف بفاتورة`, `${r.known} of ${r.parts} items invoiced`) : t('لسا ما في فواتير', 'No invoices yet')}</small></>, money(r.planned, r.currency), <><b className={r.profit < r.planned ? 'problem' : ''}>{money(r.profit, r.currency)}</b><small>{Math.round(r.pct)}%</small></>]} />}</Loaded></section></Page>
}

// ---------- paper ----------
export function PrintEvent({ id }: { id: string }) {
  const { t, tx } = useApp()
  const api = useApi<WeddingMethods>()
  const data = useLoad(async () => { const o = await api('orders.get', { id }); return { ...o, ...(await api('events.get', { quoteId: o.order.quoteId })) } }, [id])
  return <Loaded from={data}>{({ order: o, customer, event: e }) => { const rooms = Object.entries(Object.groupBy(o.lines, l => l.room || '')) as [string, typeof o.lines][]
    return <Sheet title={t('ورقة يوم الحفل', 'Event day sheet')} number={o.number} date={e.date || o.due} to={[customer.name, customer.phone, e.venue, e.time]} back={`app-order-${id}`}>
      <p>{tx(KIND[e.kind])}{e.guests > 0 && ` · ${t(`${e.guests} ضيف`, `${e.guests} guests`)}`}</p>{e.palette.length > 0 && <Palette colors={e.palette} />}{e.style && <p>{e.style}</p>}
      {e.timeline.length > 0 && <><h2>{t('برنامج اليوم', 'Schedule of the day')}</h2><Timeline rows={e.timeline} /></>}
      {rooms.map(([room, lines]) => <section key={room} className="job"><h2>{room || t('بنود تانية', 'Other items')}</h2><table><tbody>{lines.map(l => <tr key={l.id}><td className="tickbox" /><td><b>{l.qty}</b></td><td>{tx(l.calc.title)}{l.note && <small>{l.note}</small>}</td></tr>)}</tbody></table></section>)}
      {o.workNote && <p>{o.workNote}</p>}<p className="ticks"><span>{t('تحمّل', 'Loaded')}</span><span>{t('تركّب', 'Set up')}</span><span>{t('انفك ورجع', 'Taken down')}</span></p></Sheet> }}</Loaded>
}
export function PrintBuy({ id }: { id: string }) {
  const { t, tx, date } = useApp()
  const api = useApi<WeddingMethods>()
  const data = useLoad(() => api('buy.list', {}), [])
  return <Loaded from={data}>{list => { const b = list.find(x => x.id === id); return b ? <Sheet title={t('طلبية ورد', 'Flower order')} number={b.number} date={b.createdAt} to={[b.supplier, b.phone]} back="app-buying"><p><b>{t('لازم توصل قبل', 'Needed by')} {date(b.needBy)}</b></p>
    <table><thead><tr><th>{t('الصنف', 'Item')}</th><th>{t('ربطات', 'Packs')}</th><th>{t('بالربطة', 'Per pack')}</th><th>{t('المجموع', 'Total')}</th></tr></thead><tbody>{b.items.map(i => <tr key={i.ref}><td>{tx(i.label)}</td><td>{i.packs}</td><td>{i.pack}</td><td>{i.packs * i.pack} {tx(UNIT_OF[i.unit])}</td></tr>)}</tbody></table></Sheet> : <Empty action={<Button onClick={() => go('app-buying')}>{t('رجوع', 'Back')}</Button>}>{t('ما لقينا هالطلبية', 'Order not found')}</Empty> }}</Loaded>
}

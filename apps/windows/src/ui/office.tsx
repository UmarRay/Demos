import { dayOf, type Text } from '@sys/core'
import { Badge, Button, Check, CopyLink, Empty, Icon, Loaded, Modal, NumField, Page, Pick, Rows, TextField, TextPair, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { WindowMethods } from '../system'
import type { Partner, StockItem } from '../system/catalog'

// ---------- stock ----------
type Move = { code: string; color: string; name: Text; unit: StockItem['unit']; min: number; delta: number; reason: 'receive' | 'count'; have: number; fresh: boolean }
export function StockPage() {
  const { t, tx, date } = useApp()
  const api = useApi<WindowMethods>()
  const data = useLoad(() => api('stock.list', {}), [])
  const { busy, act } = useAction()
  const [f, set] = useState<Move | null>(null)
  const [low, setLow] = useState(false)
  const up = (p: Partial<Move>) => set({ ...f!, ...p })
  const units = { bar: t('بار', 'bars'), pc: t('طقم', 'kits') }
  const why = { receive: t('استلام', 'Received'), count: t('جرد', 'Stock count'), issue: t('لطلب', 'Used for') }
  return <Page title={t('المستودع', 'Stock')} sub={t('البارات والأطقم. الزجاج بينطلب عالمقاس لكل طلب.', 'Bars and kits. Glass is ordered to size for each order.')} actions={<Button kind="main" onClick={() => set({ code: '', color: '', name: { ar: '', en: '' }, unit: 'bar', min: 0, delta: 0, reason: 'receive', have: 0, fresh: true })}><Icon name="plus" />{t('مادة جديدة', 'New item')}</Button>}>
    <Loaded from={data}>{({ items, moves }) => { const few = items.filter(x => x.qty < x.min); return <div className="builder"><section className="panel">
      {few.length > 0 && <div className="notice"><p>{t(`مواد تحت الحد الأدنى: ${few.length}`, `Items below their minimum: ${few.length}`)}</p><Button small onClick={() => setLow(!low)}>{low ? t('شوف الكل', 'Show all') : t('شوفها', 'Show them')}</Button></div>}
      <Rows head={[t('المادة', 'Item'), t('الكود', 'Code'), t('الموجود', 'In stock'), t('الحد الأدنى', 'Minimum'), '']} rows={low ? few : items} empty={<Empty>{t('المستودع فاضي.', 'Stock is empty.')}</Empty>}
        cells={x => [tx(x.name), <bdi>{x.code}{x.color && ` ${x.color}`}</bdi>, x.qty < x.min ? <Badge tone="bad">{x.qty} {units[x.unit]}</Badge> : `${x.qty} ${units[x.unit]}`, x.min, <Button small onClick={() => set({ ...x, delta: 0, reason: 'receive', have: x.qty, fresh: false })}>{t('استلام أو جرد', 'Receive or count')}</Button>]} /></section>
      <aside className="panel"><h2>{t('آخر الحركات', 'Recent movements')}</h2><ul className="feed">{moves.slice(0, 25).map(m => <li key={m.id}><div>{tx(m.name)}<small>{why[m.reason]} {m.order} · {m.by} · {date(m.at)}</small></div><b className={m.delta < 0 ? 'minus' : 'plus'}><bdi>{m.delta > 0 ? '+' : ''}{m.delta}</bdi></b></li>)}</ul></aside></div> }}</Loaded>
    {f && <Modal title={f.fresh ? t('مادة جديدة', 'New item') : tx(f.name)} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); const { have: _, fresh: __, ...m } = f; if (await act(async () => { await api('stock.move', m); await data.reload() }, t('انحفظ', 'Saved'))) set(null) }}>
      {f.fresh && <div className="grid2"><TextField label={t('كود القطعة', 'Part code')} dir="ltr" required value={f.code} onChange={code => up({ code })} /><TextField label={t('كود اللون', 'Colour code')} hint={t('فاضي للحديد والأطقم', 'Empty for steel and kits')} dir="ltr" value={f.color} onChange={color => up({ color })} /><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Pick label={t('الوحدة', 'Unit')} value={f.unit} onChange={unit => up({ unit })} items={[{ id: 'bar', label: units.bar }, { id: 'pc', label: units.pc }]} /></div>}
      {!f.fresh && <Pick label={t('شو صار', 'What happened')} value={f.reason} onChange={reason => up({ reason, delta: 0 })} items={[{ id: 'receive', label: t('استلمنا بضاعة', 'Goods received') }, { id: 'count', label: t('صححنا بعد الجرد', 'Corrected after a count') }]} />}
      <div className="grid2">{f.reason === 'count' ? <NumField label={t('العدد الفعلي', 'Actual count')} value={f.have + f.delta} onChange={n => up({ delta: Math.max(0, Math.round(n)) - f.have })} /> : <NumField label={t('الكمية المستلمة', 'Quantity received')} value={f.delta} onChange={n => up({ delta: Math.max(0, Math.round(n)) })} />}<NumField label={t('الحد الأدنى', 'Minimum')} value={f.min} onChange={n => up({ min: Math.max(0, Math.round(n)) })} /></div>
      <footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </Page>
}

// ---------- money: who owes what, and what each job left ----------
export function MoneyPage() {
  const { t, money, date, settings } = useApp()
  const api = useApi<WindowMethods>()
  const data = useLoad(() => api('orders.list', {}), [])
  const [owing, setOwing] = useState(true)
  return <Page title={t('الذمم والربح', 'Balances and profit')} sub={t('مين عليه مصاري، وشو ترك كل طلب.', 'Who owes you, and what each job left.')}><Loaded from={data}>{all => {
    const today = dayOf(new Date()), cur = settings!.currency
    // Amounts in another currency are never added together.
    const rows = all.filter(o => o.currency === cur).map(o => { const paid = o.payments.reduce((n, p) => n + p.amount, 0); return { ...o, paid, left: o.totals.total - paid, late: o.due < today && o.totals.total > paid } }).sort((a, b) => b.left - a.left)
    const sum = (f: (o: (typeof rows)[number]) => number) => rows.reduce((n, o) => n + f(o), 0), net = sum(o => o.totals.net)
    const shown = owing ? rows.filter(o => o.left > 0) : rows
    return <><div className="kpis"><div><strong>{money(sum(o => o.left))}</strong><span>{t('إلنا عند الزبائن', 'Owed to you')}</span></div><div><strong>{money(sum(o => (o.late ? o.left : 0)))}</strong><span>{t('منها فات موعد تسليمه', 'Of that, past the due date')}</span></div><div><strong>{money(sum(o => o.paid))}</strong><span>{t('انقبض', 'Collected')}</span></div><div><strong>{money(sum(o => o.totals.margin))}</strong><span>{t('ربح الطلبات قبل الضريبة', 'Profit on orders, before tax')} ({net ? Math.round((100 * sum(o => o.totals.margin)) / net) : 0}%)</span></div></div>
      <div className="chips tabbar"><button type="button" aria-pressed={owing} onClick={() => setOwing(true)}>{t('عليه باقي', 'With a balance')}</button><button type="button" aria-pressed={!owing} onClick={() => setOwing(false)}>{t('كل الطلبات', 'All orders')}</button></div>
      <section className="panel"><Rows head={[t('الطلب', 'Order'), t('الزبون', 'Customer'), t('المجموع', 'Total'), t('مدفوع', 'Paid'), t('الباقي', 'Balance'), t('الربح', 'Profit'), t('التسليم', 'Due')]} rows={shown} open={o => `app-order-${o.id}`} empty={<Empty>{t('ما في مبالغ معلّقة.', 'Nothing is outstanding.')}</Empty>}
        cells={o => [o.number, o.customer, money(o.totals.total), money(o.paid), o.left > 0 ? <b>{money(o.left)}</b> : '–', `${money(o.totals.margin)} (${o.totals.marginPct.toFixed(0)}%)`, <>{date(o.due)} {o.late && <Badge tone="bad">{t('متأخر', 'Late')}</Badge>}</>]} /></section></> }}</Loaded></Page>
}

// ---------- dealers ----------
type Form = Partial<Partner> & Pick<Partner, 'name' | 'contact' | 'phone' | 'discountPct' | 'active'> & { newLink: boolean }
export function PartnersPage() {
  const { t, me, installed } = useApp()
  const api = useApi<WindowMethods>()
  const data = useLoad(() => api('partners.list', {}), [])
  const { busy, act } = useAction()
  const [f, set] = useState<Form | null>(null)
  const up = (p: Partial<Form>) => set({ ...f!, ...p })
  const slug = me.company!.slug
  return <Page title={t('الوكلاء', 'Dealers')} sub={t('كل وكيل بيرسم ويطلب من رابطه بأسعاره، وطلبه بيوصل عرض جاهز للتأكيد.', 'Each dealer draws and orders from their own link at their own prices. Orders arrive as quotes ready to confirm.')} actions={<Button kind="main" onClick={() => set({ name: '', contact: '', phone: '', discountPct: 0, active: true, newLink: false })}><Icon name="plus" />{t('وكيل', 'Dealer')}</Button>}>
    <Loaded from={data}>{all => all.length ? <div className="split">{all.map(p => <section key={p.id} className="panel"><div className="row between"><h2>{p.name} {!p.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h2><Button small onClick={() => set({ ...p, newLink: false })}>{t('تعديل', 'Edit')}</Button></div>
      <dl className="facts"><dt>{t('المسؤول', 'Contact')}</dt><dd>{p.contact} <bdi>{p.phone}</bdi></dd><dt>{t('خصمه', 'Discount')}</dt><dd>{p.discountPct}%</dd><dt>{t('عروضه', 'Quotes')}</dt><dd>{p.quotes}</dd></dl>
      <div className="row">{installed && <CopyLink hash={`site-${slug}-partner-${p.token}`} label={t('انسخ رابطه', 'Copy link')} />}<Button disabled={!p.active} onClick={() => go(`site-${slug}-partner-${p.token}`)}>{t('افتح بوابته', 'Open portal')}</Button><Button onClick={() => go(`app-customer-${p.customerId}`)}>{t('ملفه وعروضه', 'Record and quotes')}</Button></div></section>)}</div> : <Empty>{t('ضيف أول وكيل وابعتله رابطه.', 'Add a dealer and send them their link.')}</Empty>}</Loaded>
    {f && <Modal title={f.name || t('وكيل جديد', 'New dealer')} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); const { id, name, contact, phone, discountPct, active, newLink } = f; if (await act(async () => { await api('partners.save', { id, name, contact, phone, discountPct, active, newLink }); await data.reload() }, t('انحفظ', 'Saved'))) set(null) }}>
      <div className="grid2"><TextField label={t('اسم المحل', 'Business name')} required value={f.name} onChange={name => up({ name })} /><TextField label={t('المسؤول', 'Contact')} value={f.contact} onChange={contact => up({ contact })} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" value={f.phone} onChange={phone => up({ phone })} /><NumField label={t('خصمه من سعر البيع', 'Discount from list price')} suffix="%" value={f.discountPct} onChange={discountPct => up({ discountPct })} /></div>
      <Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} />{f.id && <Check label={t('اعمل رابط جديد ووقف القديم', 'Make a new link and stop the old one')} value={f.newLink} onChange={newLink => up({ newLink })} />}
      <footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </Page>
}

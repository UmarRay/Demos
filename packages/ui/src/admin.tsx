import { ORDER_STAGES, addDays, dayOf, randomId, type CoreMethods, type OrderStage, type Out, type PublicUser, type Role, type Settings, type Supplier, type Text } from '@sys/core'
import { useState } from 'react'
import { Area, Badge, Button, Check, Empty, Icon, Loaded, Modal, MoneyField, NumField, Page, Pick, Rows, TextField, TextPair, go, linkTo, useAction, useApi, useApp, useLoad } from './kit'
import { ACTION, ORDER, PAY, PO, QUOTE, ROLE, UNIT_OF } from './labels'
import { StateBadge } from './sales'

// ---------- orders ----------
export function Orders() {
  const { t, tx, date, money, has } = useApp()
  const api = useApi()
  const list = useLoad(() => api('orders.list', {}), [])
  const today = dayOf(new Date())
  return <Page title={t('الطلبات', 'Orders')} sub={t('كل طلب بيبلش لما الزبون يوافق على العرض.', 'An order opens when a customer approves a quote.')}>
    <Loaded from={list}>{all => <div className="board">{ORDER_STAGES.map(s => { const here = all.filter(o => o.stage === s); return <section key={s}><h2>{tx(ORDER[s])} <span>{here.length}</span></h2>
      {here.map(o => <a key={o.id} href={`#app-order-${o.id}`} className={s !== 'installed' && o.due < today ? 'late' : ''}><b>{o.customer}</b><span>{o.number}</span><small>{s === 'installed' ? '' : `${t('التسليم', 'Due')} ${date(o.due)}`}</small>{has('sales') && <small>{money(o.totals.total, o.currency)}</small>}</a>)}</section> })}</div>}</Loaded>
  </Page>
}
type Purchases = Out<CoreMethods['orders.get']>['purchases']
/** One order's purchases by supplier. An order panel can show it beside its own blocks. */
export function SupplierOrders({ orderId, purchases, onChanged }: { orderId: string; purchases: Purchases; onChanged(): unknown }) {
  const { t, tx, toast } = useApp()
  const api = useApi()
  const { busy, act } = useAction()
  return <section className="panel"><h2>{t('طلبات الموردين', 'Supplier orders')}</h2>
  {purchases.length ? purchases.map(p => <div key={p.id} className="po"><div className="row between"><h3>{p.supplier} · {p.number} <StateBadge map={PO} k={p.status} /></h3><div className="row">
    <Button small onClick={() => navigator.clipboard.writeText(`${p.number}\n${p.items.map(i => `${i.qty} ${tx(UNIT_OF[i.unit])} ${tx(i.label)}`).join('\n')}`).then(() => toast(t('انتسخ', 'Copied')), () => toast(t('ما قدرنا ننسخ', 'Could not copy'), true))}>{t('انسخ الطلبية', 'Copy as text')}</Button>
    {p.status !== 'received' && <Button small disabled={busy} onClick={() => act(async () => { await api('purchases.update', { id: p.id, status: p.status === 'draft' ? 'ordered' : 'received' }); await onChanged() })}>{p.status === 'draft' ? t('علّمها انطلبت', 'Mark ordered') : t('علّمها وصلت', 'Mark received')}</Button>}</div></div>
    <ul>{p.items.map((i, n) => <li key={n}><b>{i.qty} {tx(UNIT_OF[i.unit])}</b> {tx(i.label)}</li>)}</ul></div>)
    : <Empty action={<Button disabled={busy} onClick={() => act(async () => { await api('orders.purchase', { id: orderId }); await onChanged() })}>{t('جهّز طلبات الموردين', 'Prepare supplier orders')}</Button>}>{t('بنجمع المواد والقطع حسب كل مورد.', 'Materials and parts are grouped by supplier.')}</Empty>}</section>
}
export function OrderPage({ id }: { id: string }) {
  const { t, tx, ui, date, money, has } = useApp()
  const api = useApi()
  const data = useLoad(() => api('orders.get', { id }), [id])
  const { busy, act } = useAction()
  const [pay, setPay] = useState<{ id: string; amount: number; method: 'cash' | 'card' | 'transfer' } | null>(null)
  const [work, setWork] = useState<string | null>(null)
  return <Loaded from={data}>{({ order: o, customer, purchases }) => {
    const paid = o.payments.reduce((n, p) => n + p.amount, 0)
    const update = (p: { stage?: OrderStage; due?: string; workNote?: string }) => act(async () => { await api('orders.update', { id, stage: o.stage, due: o.due, workNote: o.workNote, ...p }); await data.reload() }, t('انحفظ', 'Saved'))
    const at = ORDER_STAGES.indexOf(o.stage)
    return <Page title={o.number} sub={has('sales') ? <a href={`#app-customer-${customer.id}`}>{customer.name}</a> : customer.name} actions={<>
      {ui.orderLink && ui.pages.some(p => p.id === ui.orderLink!.page && [p.need].flat().some(has)) && <Button kind="main" onClick={() => go(`app-${ui.orderLink!.page}-${id}`)}>{tx(ui.orderLink.label)}</Button>}
      <Button onClick={() => go(`print-factory-${id}`)}>{t('ورقة الورشة', 'Workshop sheet')}</Button>{has('sales') && <><Button onClick={() => go(`print-invoice-${id}`)}>{t('الفاتورة', 'Invoice')}</Button><Button onClick={() => go(`app-quote-${o.quoteId}`)}>{t('العرض', 'Quote')}</Button></>}</>}>
      <ol className="steps">{ORDER_STAGES.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'here' : ''}><button type="button" disabled={!has('orders') || busy || i === at} onClick={() => update({ stage: s })}>{tx(ORDER[s])}</button></li>)}</ol>
      <div className="builder"><div>
        <section className="panel"><h2>{t('القطع', 'Items')}</h2>{o.lines.map(l => <article key={l.id} className="line"><ui.LinePicture input={l.input} /><div><h3>{l.room && `${l.room}: `}{tx(l.calc.title)} × {l.qty}</h3><p>{l.calc.specs.map(s => `${tx(s.label)}: ${tx(s.value)}`).join(' · ')}</p>{l.note && <p><i>{l.note}</i></p>}</div>{has('sales') && <strong>{money(l.calc.unitPrice * l.qty, o.currency)}</strong>}</article>)}</section>
        {ui.panels?.order ? <ui.panels.order order={o} onChanged={() => void data.reload()} /> : has('orders') && <SupplierOrders orderId={id} purchases={purchases} onChanged={data.reload} />}
      </div><aside className="panel sticky">
        <h2>{t('المتابعة', 'Tracking')}</h2>
        {has('orders') ? <><TextField label={t('موعد التسليم', 'Due date')} type="date" value={o.due} onChange={due => due && update({ due })} /><Area label={t('ملاحظات الورشة', 'Workshop notes')} value={work ?? o.workNote} onChange={setWork} />
          {work !== null && work !== o.workNote && <Button disabled={busy} onClick={() => update({ workNote: work })}>{t('احفظ الملاحظة', 'Save note')}</Button>}</> : <p>{t('التسليم', 'Due')} {date(o.due)}</p>}
        {has('sales') && <><h2>{t('الدفعات', 'Payments')}</h2><dl className="totals"><dt>{t('المجموع', 'Total')}</dt><dd>{money(o.totals.total, o.currency)}</dd><dt>{t('مدفوع', 'Paid')}</dt><dd>{money(paid, o.currency)}</dd><dt className="big">{t('الباقي', 'Balance')}</dt><dd className="big">{money(o.totals.total - paid, o.currency)}</dd></dl>
          <ul className="feed">{o.payments.map(p => <li key={p.id}><b>{money(p.amount, o.currency)}</b><div>{tx(PAY[p.method])}<small>{date(p.at)}</small></div></li>)}</ul>
          {paid < o.totals.total && <Button className="full" kind="main" onClick={() => setPay({ id: randomId(), amount: paid ? o.totals.total - paid : o.totals.deposit || o.totals.total, method: 'cash' })}>{t('سجّل دفعة', 'Record a payment')}</Button>}</>}
        <h2>{t('السجل', 'History')}</h2><ul className="feed">{o.history.map((h, i) => <li key={i}><div>{tx(ORDER[h.stage])}<small>{h.by} · {date(h.at)}</small></div></li>)}</ul>
      </aside></div>
      {pay && <Modal title={t('سجّل دفعة', 'Record a payment')} onClose={() => setPay(null)}><div className="grid2"><MoneyField label={t('المبلغ', 'Amount')} currency={o.currency} value={pay.amount} onChange={amount => setPay({ ...pay, amount })} />
        <Pick label={t('الطريقة', 'Method')} value={pay.method} onChange={method => setPay({ ...pay, method })} items={(['cash', 'card', 'transfer'] as const).map(k => ({ id: k, label: tx(PAY[k]) }))} /></div>
        <footer className="row end"><Button onClick={() => setPay(null)}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || pay.amount <= 0} onClick={() => act(async () => { await api('orders.pay', { ...pay, orderId: id }); setPay(null); await data.reload() }, t('تسجلت الدفعة', 'Payment recorded'))}>{t('سجّل', 'Record')}</Button></footer></Modal>}
    </Page>
  }}</Loaded>
}

// ---------- reports ----------
export const Bars = ({ rows }: { rows: { label: string; value: number; text: string }[] }) => {
  const top = Math.max(1, ...rows.map(r => r.value))
  return <div className="bars">{rows.map((r, i) => <div key={i}><span>{r.label}</span><i><b style={{ width: `${(r.value / top) * 100}%` }} /></i><strong>{r.text}</strong></div>)}</div>
}
export function Reports() {
  const { t, tx, money, lang } = useApp()
  const api = useApi()
  const [days, setDays] = useState('180')
  const data = useLoad(() => api('reports.get', { from: dayOf(addDays(new Date(), -Number(days))), to: dayOf(new Date()) }), [days])
  const month = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { month: 'long', year: 'numeric' })
  return <Page title={t('التقارير', 'Reports')} actions={<Pick label={t('الفترة', 'Period')} value={days} onChange={setDays} items={[{ id: '30', label: t('آخر 30 يوم', 'Last 30 days') }, { id: '90', label: t('آخر 90 يوم', 'Last 90 days') }, { id: '180', label: t('آخر 6 شهور', 'Last 6 months') }, { id: '365', label: t('آخر سنة', 'Last year') }]} />}>
    <Loaded from={data}>{d => <>
      <div className="kpis"><div><strong>{money(d.sales, d.currency)}</strong><span>{t(`مبيعات من ${d.orders} طلب`, `Sales from ${d.orders} orders`)}</span></div><div><strong>{d.winRate.toFixed(0)}%</strong><span>{t(`وافقوا ${d.approved} من ${d.sent} عرض`, `${d.approved} of ${d.sent} quotes approved`)}</span></div>
        <div><strong>{money(d.openValue, d.currency)}</strong><span>{t('عروض ناطرة جواب', 'Quotes still open')}</span></div>{d.margin !== null && <div><strong>{d.marginPct?.toFixed(0) ?? 0}%</strong><span>{t(`ربح ${money(d.margin, d.currency)}`, `Margin, ${money(d.margin, d.currency)}`)}</span></div>}<div><strong>{money(d.sales - d.paid, d.currency)}</strong><span>{t('لسا ما اندفع', 'Still to collect')}</span></div></div>
      {d.otherCurrency > 0 && <p className="notice">{t(`${d.otherCurrency} طلب بعملة تانية مو محسوبين بالمبالغ.`, `${d.otherCurrency} orders in another currency are left out of the amounts.`)}</p>}
      <div className="split"><section className="panel"><h2>{t('المبيعات بالشهر', 'Sales by month')}</h2><Bars rows={d.months.map(m => ({ label: month.format(new Date(`${m.key}-15T12:00`)), value: m.total, text: money(m.total, d.currency) }))} /></section>
        <section className="panel"><h2>{t('المنتجات الأكتر بيع', 'Best-selling products')}</h2><Bars rows={d.products.map(p => ({ label: tx(p.title), value: p.total, text: money(p.total, d.currency) }))} /></section>
        <section className="panel"><h2>{t('حسب الموظف', 'By salesperson')}</h2><Bars rows={d.sellers.map(s => ({ label: s.name, value: s.total, text: money(s.total, d.currency) }))} /></section>
        <section className="panel"><h2>{t('وين صارت العروض', 'Where quotes stand')}</h2><Bars rows={d.funnel.map(f => ({ label: tx(QUOTE[f.key][0]), value: f.count, text: String(f.count) }))} /></section></div>
    </>}</Loaded>
  </Page>
}

// ---------- suppliers, team, settings, log ----------
export function Suppliers() {
  const { t } = useApp()
  const api = useApi()
  const list = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  const [f, set] = useState<(Omit<Supplier, 'id' | 'companyId'> & { id?: string }) | null>(null)
  return <Page title={t('الموردين', 'Suppliers')} actions={<Button kind="main" onClick={() => set({ name: '', contact: '', phone: '', email: '', leadDays: 7 })}><Icon name="plus" />{t('مورد', 'Supplier')}</Button>}>
    <Loaded from={list}>{all => <Rows rows={all} head={[t('المورد', 'Supplier'), t('الشخص', 'Contact'), t('الهاتف', 'Phone'), t('مدة التوريد', 'Lead time'), '']} cells={s => [s.name, s.contact, <span dir="ltr">{s.phone}</span>, `${s.leadDays} ${t('يوم', 'days')}`, <Button small onClick={() => set(s)}>{t('تعديل', 'Edit')}</Button>]} empty={<Empty>{t('ضيف أول مورد', 'Add your first supplier')}</Empty>} />}</Loaded>
    {f && <Modal title={t('المورد', 'Supplier')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('suppliers.save', f); set(null); await list.reload() }, t('انحفظ', 'Saved')) }}>
      <div className="grid2"><TextField label={t('الاسم', 'Name')} value={f.name} onChange={name => set({ ...f, name })} required /><TextField label={t('الشخص', 'Contact')} value={f.contact} onChange={contact => set({ ...f, contact })} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" value={f.phone} onChange={phone => set({ ...f, phone })} /><TextField label={t('الإيميل', 'Email')} type="email" dir="ltr" value={f.email} onChange={email => set({ ...f, email })} /><NumField label={t('مدة التوريد', 'Lead time')} suffix={t('يوم', 'days')} value={f.leadDays} onChange={n => set({ ...f, leadDays: Math.round(n) })} /></div>
      <footer className="row end"><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </Page>
}
export function Team() {
  const { t, tx } = useApp()
  const api = useApi()
  const list = useLoad(() => api('users.list', {}), [])
  const { busy, act } = useAction()
  type F = Omit<PublicUser, 'id' | 'companyId' | 'role'> & { id?: string; role: Exclude<Role, 'platform'>; password: string }
  const [f, set] = useState<F | null>(null)
  const roles = ['owner', 'manager', 'sales', 'workshop'] as const
  const about: Record<(typeof roles)[number], Text> = {
    owner: { ar: 'كل شي', en: 'Everything' }, manager: { ar: 'كل شي عدا الموظفين والإعدادات', en: 'Everything except team and settings' }, sales: { ar: 'زبائنه وعروضه بس، بلا كلفة', en: 'Own customers and quotes, no costs' }, workshop: { ar: 'الطلبات والمقاسات، بلا أسعار', en: 'Orders and sizes, no prices' },
  }
  return <Page title={t('الموظفين', 'Team')} actions={<Button kind="main" onClick={() => set({ name: '', email: '', role: 'sales', active: true, maxDiscountPct: 5, password: '' })}><Icon name="plus" />{t('موظف', 'Person')}</Button>}>
    <Loaded from={list}>{all => <Rows rows={all} head={[t('الاسم', 'Name'), t('الدور', 'Role'), t('بيشوف', 'Can see'), t('حد الخصم', 'Discount limit'), t('الحالة', 'Status'), '']} cells={u => [u.name, tx(ROLE[u.role]), u.role === 'platform' ? '' : tx(about[u.role]), `${u.maxDiscountPct}%`, <Badge tone={u.active ? 'good' : 'mute'}>{u.active ? t('فعّال', 'Active') : t('موقوف', 'Off')}</Badge>, <Button small onClick={() => set({ ...u, role: u.role as F['role'], password: '' })}>{t('تعديل', 'Edit')}</Button>]} empty={null} />}</Loaded>
    {f && <Modal title={t('الموظف', 'Team member')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('users.save', f); set(null); await list.reload() }, t('انحفظ', 'Saved')) }}>
      <div className="grid2"><TextField label={t('الاسم', 'Name')} value={f.name} onChange={name => set({ ...f, name })} required /><TextField label={t('الإيميل', 'Email')} type="email" dir="ltr" value={f.email} onChange={email => set({ ...f, email })} required />
        <Pick label={t('الدور', 'Role')} hint={tx(about[f.role])} value={f.role} onChange={role => set({ ...f, role })} items={roles.map(id => ({ id, label: tx(ROLE[id]) }))} /><NumField label={t('أعلى خصم', 'Discount limit')} suffix="%" value={f.maxDiscountPct} onChange={maxDiscountPct => set({ ...f, maxDiscountPct })} />
        <TextField label={f.id ? t('كلمة سر جديدة (اختياري)', 'New password (optional)') : t('كلمة السر', 'Password')} hint={t('8 أحرف أو أكتر', '8 characters or more')} type="password" autoComplete="new-password" minLength={8} value={f.password} onChange={password => set({ ...f, password })} required={!f.id} /></div>
      <Check label={t('بيقدر يدخل عالنظام', 'Can sign in')} value={f.active} onChange={active => set({ ...f, active })} />
      <footer className="row end"><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </Page>
}
export function SettingsPage() {
  const { t, lang, me, refresh, installed } = useApp()
  const api = useApi()
  const { busy, act } = useAction()
  const [name, setName] = useState(me.company!.name)
  const [s, set] = useState<Settings>(me.company!.settings)
  const up = (p: Partial<Settings>) => set({ ...s, ...p })
  const currencies = Intl.supportedValuesOf('currency')
  const label = new Intl.DisplayNames(lang === 'ar' ? 'ar' : 'en', { type: 'currency' })
  const day = new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { weekday: 'long' })
  return <Page title={t('الإعدادات', 'Settings')}>
    <form onSubmit={e => { e.preventDefault(); void act(async () => { await api('settings.save', { name, settings: s }); await refresh() }, t('انحفظت الإعدادات', 'Settings saved')) }}>
      <section className="panel"><h2>{t('الشركة', 'Company')}</h2><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={name} onChange={setName} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" value={s.phone} onChange={phone => up({ phone })} /><TextField label={t('الإيميل', 'Email')} type="email" dir="ltr" value={s.email} onChange={email => up({ email })} /><TextPair label={t('العنوان', 'Address')} value={s.address} onChange={address => up({ address })} /><TextPair area label={t('جملة الترحيب بالموقع', 'Website welcome line')} value={s.intro} onChange={intro => up({ intro })} /></div></section>
      <section className="panel"><h2>{t('البلد والعملة والضريبة', 'Country, currency and tax')}</h2><p className="muted">{t('تغيير العملة ما بيحوّل أرقام الكتالوج ولا العروض القديمة، راجع قوائم الأسعار بعده.', 'Changing the currency does not convert catalog prices or existing quotes. Review your price lists afterwards.')}</p><div className="grid2">
        <TextField label={t('البلد', 'Country')} value={s.country} onChange={country => up({ country })} /><Pick label={t('العملة', 'Currency')} value={s.currency} onChange={currency => up({ currency })} items={currencies.map(id => ({ id, label: `${id} · ${label.of(id)}` }))} />
        <TextPair label={t('اسم الضريبة', 'Tax name')} value={s.taxName} onChange={taxName => up({ taxName })} /><NumField label={t('نسبة الضريبة', 'Tax rate')} suffix="%" value={s.taxPct} onChange={taxPct => up({ taxPct })} />
        <Pick label={t('وحدة القياس', 'Measuring unit')} value={s.unit} onChange={unit => up({ unit })} items={[{ id: 'cm', label: t('سنتيمتر', 'Centimetres') }, { id: 'mm', label: t('مليمتر', 'Millimetres') }, { id: 'm', label: t('متر', 'Metres') }, { id: 'in', label: t('إنش', 'Inches') }]} /></div>
        <Check label={t('الأسعار بالكتالوج شاملة الضريبة', 'Catalog prices already include tax')} value={s.taxInclusive} onChange={taxInclusive => up({ taxInclusive })} /></section>
      <section className="panel"><h2>{t('العروض', 'Quotes')}</h2><div className="grid2"><NumField label={t('الدفعة الأولى', 'Deposit')} suffix="%" value={s.depositPct} onChange={depositPct => up({ depositPct })} /><NumField label={t('مدة صلاحية العرض', 'Quote is valid for')} suffix={t('يوم', 'days')} value={s.validDays} onChange={n => up({ validDays: Math.round(n) })} /><TextPair area label={t('الشروط', 'Terms')} value={s.terms} onChange={terms => up({ terms })} /></div></section>
      <section className="panel"><h2>{t('الموقع العام والمواعيد', 'Public site and visits')}</h2><p><a href={`#site-${me.company!.slug}`}>{installed ? linkTo(`site-${me.company!.slug}`) : t('افتح الموقع العام', 'Open the public site')}</a></p><Check label={t('اعرض الأسعار للزوار', 'Show prices to visitors')} value={s.publicPrices} onChange={publicPrices => up({ publicPrices })} />
        <div className="grid2"><NumField label={t('أول موعد الساعة', 'First visit at')} value={s.openHour} onChange={n => up({ openHour: Math.round(n) })} /><NumField label={t('الإغلاق الساعة', 'Closing at')} value={s.closeHour} onChange={n => up({ closeHour: Math.round(n) })} /><NumField label={t('مدة زيارة القياس', 'Measuring visit')} suffix={t('دقيقة', 'min')} value={s.visitMins} onChange={n => up({ visitMins: Math.round(n) })} /></div>
        <fieldset><legend>{t('أيام العطلة', 'Days off')}</legend><div className="row">{[0, 1, 2, 3, 4, 5, 6].map(d => <Check key={d} label={day.format(new Date(2026, 1, 1 + d))} value={s.daysOff.includes(d)} onChange={on => up({ daysOff: on ? [...s.daysOff, d] : s.daysOff.filter(x => x !== d) })} />)}</div></fieldset></section>
      <div className="savebar"><Button type="submit" kind="main" disabled={busy}>{t('احفظ الإعدادات', 'Save settings')}</Button></div>
    </form>
  </Page>
}
export function ActivityPage() {
  const { t, tx, date } = useApp()
  const api = useApi()
  const list = useLoad(() => api('activity.list', {}), [])
  return <Page title={t('سجل الحركات', 'Activity log')}><Loaded from={list}>{all => <Rows rows={all} head={[t('شو صار', 'What'), t('على شو', 'On'), t('مين', 'Who'), t('إيمتى', 'When')]} cells={a => [ACTION[a.action] ? tx(ACTION[a.action]) : a.action.startsWith('order.') ? `${t('الطلب صار', 'Order moved to')} ${tx(ORDER[a.action.slice(6) as OrderStage])}` : a.action, a.subject, a.by || t('الزبون', 'Customer'), date(a.at)]} empty={<Empty>{t('أي عرض أو تعديل بينعمل بيطلع هون.', 'Every quote and change shows up here.')}</Empty>} />}</Loaded></Page>
}

// ---------- platform ----------
export function Platform() {
  const { t, tx, date } = useApp()
  const api = useApi()
  const list = useLoad(() => api('platform.list', {}), [])
  const { busy, act } = useAction()
  const blank = { name: { ar: '', en: '' }, slug: '', country: '', currency: 'USD', ownerName: '', ownerEmail: '', password: '' }
  const [f, set] = useState<typeof blank | null>(null)
  return <Page title={t('الشركات المشتركة', 'Companies')} sub={t('كل شركة إلها كتالوجها وزبائنها، وما بتشوف غيرها.', 'Each company has its own catalog and customers and cannot see the others.')} actions={<Button kind="main" onClick={() => set(blank)}><Icon name="plus" />{t('شركة', 'Company')}</Button>}>
    <Loaded from={list}>{all => <Rows rows={all} head={[t('الشركة', 'Company'), t('الرابط', 'Link'), t('العملة', 'Currency'), t('موظفين', 'People'), t('عروض', 'Quotes'), t('طلبات', 'Orders'), t('من تاريخ', 'Since'), '']} cells={c => [tx(c.name), <a href={`#site-${c.slug}`}>{c.slug}</a>, c.currency, c.users, c.quotes, c.orders, date(c.createdAt), <Button small kind={c.active ? 'danger' : 'plain'} disabled={busy} onClick={() => act(async () => { await api('platform.toggle', { id: c.id, active: !c.active }); await list.reload() })}>{c.active ? t('وقّفها', 'Suspend') : t('فعّلها', 'Activate')}</Button>]} empty={null} />}</Loaded>
    {f && <Modal title={t('شركة جديدة', 'New company')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('platform.create', f); set(null); await list.reload() }, t('انعملت الشركة', 'Company created')) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => set({ ...f, name })} /><TextField label={t('الرابط (أحرف إنكليزية وأرقام)', 'Link name')} dir="ltr" pattern="[a-z0-9]{2,30}" value={f.slug} onChange={slug => set({ ...f, slug: slug.toLowerCase() })} required /><TextField label={t('البلد', 'Country')} value={f.country} onChange={country => set({ ...f, country })} /><TextField label={t('العملة (3 أحرف)', 'Currency code')} dir="ltr" pattern="[A-Z]{3}" value={f.currency} onChange={c => set({ ...f, currency: c.toUpperCase() })} required />
        <TextField label={t('اسم المالك', 'Owner name')} value={f.ownerName} onChange={ownerName => set({ ...f, ownerName })} required /><TextField label={t('إيميل المالك', 'Owner email')} type="email" dir="ltr" value={f.ownerEmail} onChange={ownerEmail => set({ ...f, ownerEmail })} required /><TextField label={t('كلمة السر', 'Password')} type="password" autoComplete="new-password" minLength={8} value={f.password} onChange={password => set({ ...f, password })} required /></div>
      <footer className="row end"><Button type="submit" kind="main" disabled={busy}>{t('اعمل الشركة', 'Create company')}</Button></footer></form></Modal>}
  </Page>
}

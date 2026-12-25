import { Badge, Button, Check, CopyLink, Empty, Icon, Loaded, MoneyField, NumField, Page, Pick, TextField, TextPair, go, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { Dealer, Pricing, Region } from '../system/catalog'
import { defaultDesign } from '../system/engine'
import type { Plan } from '../system/methods'
import { HouseArt } from './art'
import { Designer } from './designer'
import { EMPTY, EditModal, Remove, useEditor, type Draft, type Editor } from './editor'

export function PricingPage() {
  const { t, tx, money } = useApp()
  const ed = useEditor(), { api, cat, busy, save } = ed
  const [r, setR] = useState<(Draft<Region> & { text: string }) | null>(null)
  const up = (p: Partial<Region & { text: string }>) => setR({ ...r!, ...p })
  return <Page title={t('قواعد التسعير والتوصيل', 'Pricing and delivery')}>
    <Loaded from={cat}>{c => <div className="split"><PricingForm key={JSON.stringify(c.pricing)} value={c.pricing} ed={ed} />
      <section className="panel"><div className="row between"><h2>{t('مناطق التوصيل', 'Delivery areas')}</h2><Button small onClick={() => setR({ name: EMPTY, codes: [], markupPct: 0, delivery: 0, deliveryCost: 0, active: true, text: '' })}>{t('زيد منطقة', 'Add an area')}</Button></div>
        {c.regions.length ? <ul className="feed">{c.regions.map(x => <li key={x.id} className={x.active ? '' : 'off'}><div>{tx(x.name)} {!x.active && <Badge tone="mute">{t('موقوفة', 'Off')}</Badge>}<small>{t('الرموز', 'Codes')}: <span dir="ltr">{x.codes.join(', ') || '–'}</span>{x.markupPct !== 0 && ` · ${t('فرق سعر', 'Price')} ${x.markupPct > 0 ? '+' : ''}${x.markupPct}%`}</small></div><b>{money(x.delivery)}</b><Button small onClick={() => setR({ ...x, text: x.codes.join(', ') })}>{t('تعديل', 'Edit')}</Button></li>)}</ul> : <Empty>{t('ضيف المناطق اللي بتوصّل إلها مع أجرتها.', 'Add the areas you deliver to, with their price.')}</Empty>}</section></div>}</Loaded>
    {r && <EditModal title={tx(r.name) || t('منطقة جديدة', 'New area')} busy={busy} onClose={() => setR(null)} onSave={async () => { const { text, ...rest } = r, region: Draft<Region> = { ...rest, codes: [...new Set(text.split(/[\s,،]+/).filter(Boolean))] }; if (await save(() => api('regions.save', region))) setR(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={r.name} onChange={name => up({ name })} /><TextField label={t('الرموز البريدية', 'Area codes')} dir="ltr" hint={t('افصل بينها بفاصلة', 'Separate them with commas')} value={r.text} onChange={text => up({ text })} /><NumField label={t('فرق السعر بهالمنطقة', 'Price change in this area')} suffix="%" value={r.markupPct} onChange={markupPct => up({ markupPct })} /><MoneyField label={t('أجرة التوصيل', 'Delivery price')} value={r.delivery} onChange={delivery => up({ delivery })} /><MoneyField label={t('كلفة التوصيل علينا', 'Our delivery cost')} value={r.deliveryCost} onChange={deliveryCost => up({ deliveryCost })} /></div>
      <Check label={t('فعّالة', 'Active')} value={r.active} onChange={active => up({ active })} /></EditModal>}
  </Page>
}
function PricingForm({ value, ed }: { value: Pricing; ed: Editor }) {
  const { t, settings } = useApp()
  const [f, set] = useState({ ...value, text: value.rent.months.join(', ') })
  const up = (p: Partial<typeof f>) => set({ ...f, ...p })
  return <form className="panel" onSubmit={e => { e.preventDefault(); const { id: _, companyId: __, text, ...p } = f; void ed.save(() => ed.api('pricing.save', { ...p, rent: { ...p.rent, months: text.split(/[\s,،]+/).filter(Boolean).map(Number) } })) }}>
    <h2>{t('على كل الأسعار', 'On every price')}</h2><div className="grid2"><NumField label={t('نسبة زيادة عامة', 'General markup')} suffix="%" value={f.markupPct} onChange={markupPct => up({ markupPct })} /><NumField label={t('رسم إضافي', 'Surcharge')} suffix="%" value={f.surcharge.pct} onChange={pct => up({ surcharge: { ...f.surcharge, pct } })} /><TextPair label={t('اسم الرسم', 'Surcharge name')} value={f.surcharge.name} onChange={name => up({ surcharge: { ...f.surcharge, name } })} /></div>
    <h2>{t('شو بيشوف الزائر', 'What visitors see')}</h2>{!settings!.publicPrices && <p className="muted">{t('الأسعار مخفية هلأ من الإعدادات.', 'Prices are hidden in Settings at the moment.')} <a href="#app-settings">{t('الإعدادات', 'Settings')}</a></p>}
    <div className="grid2"><Pick label={t('السعر بالموقع', 'Price on the site')} value={f.show} onChange={show => up({ show })} items={[{ id: 'exact', label: t('السعر الدقيق', 'The exact price') }, { id: 'range', label: t('من – إلى', 'A range') }]} />{f.show === 'range' && <NumField label={t('الفرق بالاتجاهين', 'Up and down by')} suffix="%" value={f.rangePct} onChange={rangePct => up({ rangePct })} />}</div>
    <h2>{t('تقسيط تقديري', 'Instalment estimate')}</h2><Check label={t('اعرضه تحت السعر', 'Show it under the price')} value={f.rent.on} onChange={on => up({ rent: { ...f.rent, on } })} />
    {f.rent.on && <div className="grid2"><TextField label={t('عدد الأشهر', 'Months')} dir="ltr" hint={t('افصل بينها بفاصلة', 'Separate them with commas')} value={f.text} onChange={text => up({ text })} /><NumField label={t('نسبة سنوية بسيطة', 'Simple yearly rate')} suffix="%" value={f.rent.yearlyPct} onChange={yearlyPct => up({ rent: { ...f.rent, yearlyPct } })} /></div>}
    <p className="muted">{t('الضريبة والدفعة الأولى بصفحة الإعدادات.', 'Tax and deposit are on the Settings page.')}</p>
    <footer className="row end"><Button type="submit" kind="main" disabled={ed.busy}>{t('حفظ', 'Save')}</Button></footer></form>
}

export function PlansPage() {
  const { t, tx } = useApp()
  const { api, cat, busy, save } = useEditor()
  const list = useLoad(() => api('plans.list', {}), [])
  const [f, set] = useState<Draft<Plan> | null>(null)
  const done = async (fn: () => Promise<unknown>) => { if (await save(fn)) { set(null); void list.reload() } }
  return <Page title={t('تصاميم جاهزة', 'Ready designs')} sub={t('بيبلش منها الزائر بدل ما يبدأ من الصفر.', 'Visitors start from these instead of an empty design.')} actions={<Button kind="main" disabled={!cat.data?.models.some(m => m.active)} onClick={() => set({ name: EMPTY, about: EMPTY, isPublic: true, input: defaultDesign(cat.data!, cat.data!.models.find(m => m.active)!.id) })}><Icon name="plus" />{t('تصميم', 'Design')}</Button>}>
    <Loaded from={cat}>{c => <Loaded from={list}>{all => all.length ? <div className="catgrid">{all.map(p => <article key={p.id}><HouseArt cat={c} d={p.input} /><div><h3>{tx(p.name)} {!p.isPublic && <Badge tone="mute">{t('مخفي', 'Hidden')}</Badge>}</h3><small>{tx(p.about)}</small><Button small onClick={() => set(p)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article>)}</div> : <Empty>{t('ضيف أول تصميم جاهز.', 'Add your first ready design.')}</Empty>}</Loaded>}</Loaded>
    {f && cat.data && <EditModal title={tx(f.name) || t('تصميم جاهز جديد', 'New ready design')} busy={busy} onClose={() => set(null)} onSave={() => done(() => api('plans.save', f))} extra={f.id && <Remove disabled={busy} onClick={() => done(() => api('plans.remove', { id: f.id! }))} />}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => set({ ...f, name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => set({ ...f, about })} /></div><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => set({ ...f, isPublic })} />
      <Designer cat={cat.data} value={f.input} onChange={input => set({ ...f, input })} /></EditModal>}
  </Page>
}

export function DealersPage() {
  const { t, tx, me, money, has, installed } = useApp()
  const { api, cat, busy, save } = useEditor()
  const list = useLoad(() => api('dealers.list', {}), []), team = useLoad(() => api('team.list', {}), [])
  const [f, set] = useState<Draft<Dealer> | null>(null)
  const up = (p: Partial<Dealer>) => set({ ...f!, ...p })
  const sellers = (team.data ?? []).filter(u => u.role === 'sales' && u.active), slug = me.company!.slug
  const free = sellers.filter(u => !list.data?.some(d => d.userId === u.id && d.id !== f?.id))
  return <Page title={t('الوكلاء', 'Dealers')} sub={t('لكل وكيل رابط باسمه، وبيشوف زبائنه بس.', 'Each dealer has a site in their name and sees only their own customers.')} actions={has('admin') && <Button kind="main" disabled={!team.data} onClick={() => set({ name: EMPTY, code: '', phone: '', address: EMPTY, userId: '', regionIds: [], commissionPct: 5, active: true })}><Icon name="plus" />{t('وكيل', 'Dealer')}</Button>}>
    <Loaded from={list}>{all => all.length ? <div className="split">{all.map(d => <section key={d.id} className={`panel ${d.active ? '' : 'off'}`}><div className="row between"><h2>{tx(d.name)}</h2>{!d.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</div>
      <dl className="facts"><dt>{t('الحساب', 'Account')}</dt><dd>{team.data?.find(u => u.id === d.userId)?.name ?? '–'}</dd><dt>{t('الهاتف', 'Phone')}</dt><dd dir="ltr">{d.phone || '–'}</dd><dt>{t('المناطق', 'Areas')}</dt><dd>{d.regionIds.map(id => tx(cat.data?.regions.find(r => r.id === id)?.name)).filter(Boolean).join(t('، ', ', ')) || t('كل المناطق', 'All areas')}</dd><dt>{t('زبائن', 'Customers')}</dt><dd>{d.leads}</dd><dt>{t('طلبات', 'Orders')}</dt><dd>{d.orders} · {money(d.net)}</dd><dt>{t('عمولة', 'Commission')} {d.commissionPct}%</dt><dd>{money(d.commission)}</dd></dl>
      <div className="row">{d.active && <Button small onClick={() => go(`site-${slug}-${d.code}`)}>{t('افتح موقعه', 'Open their site')}</Button>}{d.active && installed && <CopyLink hash={`site-${slug}-${d.code}`} label={t('انسخ رابطه', 'Copy their link')} />}{has('admin') && <Button small onClick={() => { const { leads: _, orders: __, net: ___, commission: ____, ...x } = d; set(x) }}>{t('تعديل', 'Edit')}</Button>}</div></section>)}</div> : <Empty>{t('ضيف وكيل وبيصير إله رابط باسمه.', 'Add a dealer and they get a link in their name.')}</Empty>}</Loaded>
    {f && <EditModal title={tx(f.name) || t('وكيل جديد', 'New dealer')} busy={busy || !f.userId} onClose={() => set(null)} onSave={async () => { if (await save(() => api('dealers.save', f))) { set(null); void list.reload() } }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextField label={t('اسمه بالرابط', 'Name in the link')} dir="ltr" pattern="[a-z0-9]{2,20}" hint={t('أحرف إنكليزية صغيرة وأرقام', 'Small English letters and digits')} required value={f.code} onChange={code => up({ code })} /><TextField label={t('الهاتف', 'Phone')} dir="ltr" value={f.phone} onChange={phone => up({ phone })} /><TextPair label={t('العنوان', 'Address')} value={f.address} onChange={address => up({ address })} />
        <Pick label={t('حساب الدخول', 'Sign-in account')} hint={t('موظف مبيعات، بتضيفه من صفحة الموظفين.', 'A salesperson, added on the Team page.')} value={f.userId} onChange={userId => up({ userId })} items={[{ id: '', label: t('اختار', 'Choose') }, ...free.map(u => ({ id: u.id, label: u.name }))]} /><NumField label={t('العمولة من الصافي', 'Commission on net sales')} suffix="%" value={f.commissionPct} onChange={commissionPct => up({ commissionPct })} /></div>
      <fieldset><legend>{t('مناطقه (فاضي يعني كلها)', 'Their areas (none means all)')}</legend><div className="row">{cat.data?.regions.map(r => <Check key={r.id} label={tx(r.name)} value={f.regionIds.includes(r.id)} onChange={on => up({ regionIds: on ? [...f.regionIds, r.id] : f.regionIds.filter(x => x !== r.id) })} />)}</div></fieldset><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /></EditModal>}
  </Page>
}

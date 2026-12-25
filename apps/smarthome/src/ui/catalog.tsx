import { ORDER_STAGES, currencyDigits, randomId, type OrderStage } from '@sys/core'
import { Area, Badge, Button, Check, Empty, Icon, Loaded, Modal, MoneyField, NumField, ORDER, Page, Pick, TextField, TextPair, parseNum, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { SmartMethods } from '../system'
import { EFFECTS, LOOKS, NO_HOURS, PHASE, PHASES, ROOMS, type Bundle, type Effect, type Item, type Look, type Plan, type Rates, type Tech, type Trade } from '../system/catalog'
import { isolate } from '../system/engine'
import { DeviceArt } from './art'
import { HoursFields, forgetCatalog, useCatalog } from './line'
import { parseTable } from './table'

type Draft<T> = Omit<T, 'id' | 'companyId'> & { id?: string }
const EMPTY = { ar: '', en: '' }
const NO_TECH: Tech = { watts: 0, units: 0, unitsOut: 0, ports: 0, portsOut: 0, poe: 0, poeOut: 0 }
const EFFECT: Record<Effect, { ar: string; en: string }> = { none: { ar: 'بلا رسم', en: 'Nothing' }, light: { ar: 'ضو', en: 'Light' }, sound: { ar: 'صوت', en: 'Sound' }, screen: { ar: 'شاشة', en: 'Screen' }, shade: { ar: 'ستارة', en: 'Shade' }, climate: { ar: 'حرارة', en: 'Thermostat' }, guard: { ar: 'كاميرا وقفل', en: 'Camera and lock' }, wifi: { ar: 'واي فاي', en: 'Wi-Fi' } }

function useEditor() {
  const api = useApi<SmartMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  const save = (fn: () => Promise<unknown>) => act(async () => { await fn(); forgetCatalog(); await cat.reload() }, t('انحفظ', 'Saved'))
  return { api, cat, suppliers: suppliers.data ?? [], busy, save, act }
}
const Foot = ({ busy, onClose }: { busy: boolean; onClose(): void }) => { const { t } = useApp(); return <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer> }
function Looks({ value, color, onChange }: { value: Look; color: string; onChange(l: Look): void }) {
  const { t } = useApp()
  return <fieldset><legend>{t('الرسمة', 'Picture')}</legend><div className="looks">{LOOKS.filter(l => l !== 'plan' && l !== 'work').map(l => <button key={l} type="button" aria-label={l} aria-pressed={l === value} onClick={() => onChange(l)}><DeviceArt look={l} color={color} /></button>)}</div></fieldset>
}

export function ItemsPage() {
  const { t, tx, money, has } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<Draft<Item> | null>(null)
  const [q, setQ] = useState('')
  const [trade, setTrade] = useState('all')
  const [importing, setImporting] = useState(false)
  const up = (p: Partial<Item>) => set({ ...f!, ...p })
  const tech = (k: keyof Tech, ar: string, en: string, suffix: string) => <NumField label={t(ar, en)} suffix={suffix} value={f!.tech[k]} onChange={n => up({ tech: { ...f!.tech, [k]: Math.max(0, n) } })} />
  return <Page title={t('الأجهزة والأسعار', 'Equipment and prices')} sub={t('كل جهاز بسعره وكلفته وساعات شغله.', 'Every item with its price, cost and labour hours.')} actions={<><Button disabled={!suppliers.length} onClick={() => setImporting(true)}><Icon name="upload" />{t('استيراد قائمة', 'Import a list')}</Button>
    <Button kind="main" disabled={!suppliers.length || !cat.data?.trades.length} onClick={() => set({ name: EMPTY, about: EMPTY, brand: '', sku: '', tradeId: cat.data!.trades[0].id, supplierId: suppliers[0].id, look: 'hub', price: 0, cost: 0, active: true, hours: NO_HOURS, tech: NO_TECH, tracked: true, warrantyMonths: 24 })}><Icon name="plus" />{t('جهاز', 'Item')}</Button></>}>
    <Loaded from={cat}>{c => { const shown = c.items.filter(i => (trade === 'all' || i.tradeId === trade) && `${i.name.ar} ${i.name.en} ${i.brand} ${i.sku}`.toLowerCase().includes(q.trim().toLowerCase())); return <>
      <div className="filters"><input type="search" aria-label={t('بحث', 'Search')} placeholder={t('دوّر بالاسم أو الموديل', 'Search name or model')} value={q} onChange={e => setQ(e.target.value)} />
        <div className="chips">{[{ id: 'all', name: { ar: 'الكل', en: 'All' } }, ...c.trades].map(x => <button key={x.id} type="button" aria-pressed={trade === x.id} onClick={() => setTrade(x.id)}>{tx(x.name)}</button>)}</div></div>
      {!suppliers.length && <p className="notice">{t('ضيف مورد أول من صفحة الموردين.', 'Add a supplier first, on the Suppliers page.')}</p>}
      {shown.length ? <ul className="itemlist">{shown.map(i => <li key={i.id} className={i.active ? '' : 'off'}><DeviceArt look={i.look} color={c.trades.find(x => x.id === i.tradeId)?.color ?? '#6a7d7b'} /><div><b>{tx(i.name)}</b><small dir="ltr">{i.brand} {i.sku}</small></div><span className="figures"><b>{money(i.price)}</b>{has('costs') && <small>{t('كلفة', 'cost')} {money(i.cost)}{i.price > 0 && ` · ${Math.round((1 - i.cost / i.price) * 100)}%`}</small>}</span>{!i.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}<Button small onClick={() => set(i)}>{t('تعديل', 'Edit')}</Button></li>)}</ul> : <Empty>{t('ما في أجهزة بهالبحث.', 'No equipment matches.')}</Empty>}
    </> }}</Loaded>
    {f && cat.data && <Modal wide title={tx(f.name) || t('جهاز جديد', 'New item')} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(() => api('items.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextField label={t('الماركة', 'Brand')} value={f.brand} onChange={brand => up({ brand })} /><TextField label={t('الموديل', 'Model')} dir="ltr" value={f.sku} onChange={sku => up({ sku })} />
        <Pick label={t('القسم', 'System')} value={f.tradeId} onChange={tradeId => up({ tradeId })} items={cat.data.trades.map(x => ({ id: x.id, label: tx(x.name) }))} /><Pick label={t('المورد', 'Supplier')} value={f.supplierId} onChange={supplierId => up({ supplierId })} items={suppliers.map(x => ({ id: x.id, label: x.name }))} />
        <MoneyField label={t('سعر البيع', 'Selling price')} value={f.price} onChange={price => up({ price })} /><MoneyField label={t('الكلفة', 'Cost')} value={f.cost} onChange={cost => up({ cost })} hint={f.price > 0 ? `${t('هامش الربح', 'Margin')} ${Math.round((1 - f.cost / f.price) * 100)}%` : undefined} /></div>
      <h3>{t('ساعات الشغل للقطعة', 'Labour hours for one piece')}</h3><HoursFields value={f.hours} onChange={hours => up({ hours })} />
      <details><summary>{t('أرقام المهندس: كهرباء وشبكة وخزانة', 'Engineering figures: power, network, rack')}</summary><div className="grid4">{tech('watts', 'بيسحب كهرباء', 'Power used', 'W')}{tech('units', 'بياخد بالخزانة', 'Rack space used', 'U')}{tech('ports', 'بياخد منافذ شبكة', 'Network ports used', '')}{tech('poe', 'بيسحب PoE', 'PoE used', 'W')}{tech('unitsOut', 'بيعطي مكان خزانة', 'Rack space given', 'U')}{tech('portsOut', 'بيعطي منافذ', 'Network ports given', '')}{tech('poeOut', 'بيعطي PoE', 'PoE given', 'W')}</div></details>
      <div className="grid2"><NumField label={t('الكفالة', 'Warranty')} suffix={t('شهر', 'months')} value={f.warrantyMonths} onChange={n => up({ warrantyMonths: Math.max(0, Math.round(n)) })} /></div>
      <div className="row"><Check label={t('إله رقم تسلسلي ومنتابعه بعد التركيب', 'Has a serial number we track after installation')} value={f.tracked} onChange={tracked => up({ tracked })} /><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /></div>
      <Looks value={f.look} color={cat.data.trades.find(x => x.id === f.tradeId)?.color ?? '#6a7d7b'} onChange={look => up({ look })} />
      <Foot busy={busy} onClose={() => set(null)} /></form></Modal>}
    {importing && cat.data && <ImportModal items={cat.data.items} trades={cat.data.trades} suppliers={suppliers} onClose={() => setImporting(false)} onDone={async () => { forgetCatalog(); await cat.reload(); setImporting(false) }} />}
  </Page>
}

const FIELDS = ['skip', 'sku', 'brand', 'name', 'cost', 'price'] as const
type FieldId = (typeof FIELDS)[number]
const GUESS: [FieldId, RegExp][] = [['sku', /sku|model|part|code|موديل|رمز|كود/i], ['brand', /brand|manufacturer|make|ماركة|شركة/i], ['cost', /cost|dealer|net|كلفة|تكلفة|جملة/i], ['price', /price|msrp|retail|سعر/i], ['name', /name|desc|item|product|اسم|وصف|صنف/i]]
/** Reads a supplier's list pasted from a spreadsheet or saved as CSV, and shows what will change before saving. */
function ImportModal({ items, trades, suppliers, onClose, onDone }: { items: Item[]; trades: Trade[]; suppliers: { id: string; name: string }[]; onClose(): void; onDone(): Promise<void> }) {
  const { t, tx, money, settings, toast } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const [text, setText] = useState('')
  const [map, setMap] = useState<FieldId[]>([])
  const [supplierId, setSupplier] = useState(suppliers[0].id)
  const [tradeId, setTrade] = useState(trades[0]?.id ?? '')
  const grid = parseTable(text)
  const read = (s: string) => {
    setText(s)
    const used = new Set<FieldId>()
    setMap((parseTable(s)[0] ?? []).map(h => { const hit = GUESS.find(([id, re]) => !used.has(id) && re.test(h))?.[0]; if (hit) used.add(hit); return hit ?? 'skip' }))
  }
  const names: Record<FieldId, string> = { skip: t('ما بدنا ياه', 'Ignore'), sku: t('الموديل', 'Model'), brand: t('الماركة', 'Brand'), name: t('الاسم', 'Name'), cost: t('الكلفة', 'Cost'), price: t('سعر البيع', 'Selling price') }
  const at = (row: string[], f: FieldId) => (map.includes(f) ? row[map.indexOf(f)]?.trim() ?? '' : '')
  const unit = 10 ** currencyDigits(settings!.currency)
  const amount = (s: string) => { const n = parseNum(s.replace(/[^\d.,٠-٩٫-]/g, '').replace(/[,٬](?=\d{3}(\D|$))/g, '')); return n === null || n < 0 ? null : Math.round(n * unit) }
  const rows = grid.slice(1).map(r => ({ sku: at(r, 'sku').slice(0, 200), brand: at(r, 'brand').slice(0, 200), name: at(r, 'name').slice(0, 200), cost: amount(at(r, 'cost')), price: amount(at(r, 'price')) })).filter(r => r.sku && (r.cost !== null || r.price !== null))
  const known = new Map(items.filter(i => i.supplierId === supplierId).map(i => [i.sku.toLowerCase(), i]))
  const old = rows.flatMap(r => { const i = known.get(r.sku.toLowerCase()); return i ? [{ r, i }] : [] })
  const changed = old.filter(({ r, i }) => (r.cost !== null && r.cost !== i.cost) || (r.price !== null && r.price !== i.price))
  const dearer = changed.filter(({ r, i }) => r.cost !== null && r.cost > i.cost)
  const ready = map.includes('sku') && (map.includes('cost') || map.includes('price')) && rows.length > 0
  return <Modal wide title={t('استيراد قائمة مورد', 'Import a supplier list')} onClose={onClose}>
    <p className="muted">{t('انسخ الجدول من إكسل والصقه هون، أو اختار ملف CSV. أول سطر لازم يكون عناوين الأعمدة.', 'Copy the table from Excel and paste it here, or choose a CSV file. The first row must be the column titles.')}</p>
    <div className="grid2"><Pick label={t('المورد', 'Supplier')} value={supplierId} onChange={setSupplier} items={suppliers.map(x => ({ id: x.id, label: x.name }))} /><Pick label={t('قسم الأجهزة الجديدة', 'System for new items')} value={tradeId} onChange={setTrade} items={trades.map(x => ({ id: x.id, label: tx(x.name) }))} /></div>
    <Area label={t('القائمة', 'The list')} rows={5} value={text} onChange={read} />
    <div className="row"><input type="file" accept=".csv,.tsv,.txt,text/csv" aria-label={t('ملف CSV', 'CSV file')} onChange={async e => { const f = e.target.files?.[0]; if (f) read(await f.text()) }} /><Button small kind="quiet" onClick={() => read('Model\tBrand\tName\tDealer cost\tPrice\nW7\tPacketry\tCeiling Wi-Fi point\t142\t\nS8P\tPacketry\t8-port PoE switch\t132\t225\nW7-OUT\tPacketry\tOutdoor Wi-Fi point\t188\t')}>{t('جرّب قائمة جاهزة', 'Try a sample list')}</Button></div>
    {grid.length > 1 && <><div className="sheet"><table><thead><tr>{grid[0].map((h, i) => <th key={i}><small>{h}</small><select aria-label={`${t('عمود', 'Column')} ${h}`} value={map[i] ?? 'skip'} onChange={e => setMap(grid[0].map((_, k) => (k === i ? (e.target.value as FieldId) : map[k] === e.target.value && e.target.value !== 'skip' ? 'skip' : map[k] ?? 'skip')))}>{FIELDS.map(f => <option key={f} value={f}>{names[f]}</option>)}</select></th>)}</tr></thead><tbody>{grid.slice(1, 6).map((r, i) => <tr key={i}>{grid[0].map((_, k) => <td key={k}>{r[k]}</td>)}</tr>)}</tbody></table></div>
      <p>{ready ? t(`${rows.length - old.length} جهاز جديد، و${changed.length} رح يتغير سعرهم أو كلفتهم.`, `${rows.length - old.length} new items, ${changed.length} with a new price or cost.`) : t('حدد عمود الموديل وعمود الكلفة أو السعر.', 'Choose the model column and a cost or price column.')}</p>
      {dearer.length > 0 && <div className="notice"><p>{t('الكلفة زادت، راجع سعر البيع:', 'Cost went up, check the selling price:')} {dearer.slice(0, 5).map(({ r, i }) => `${i.sku} ${money(i.cost)} ← ${money(r.cost!)}`).join(t('، ', ', '))}</p></div>}</>}
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || !ready || !tradeId} onClick={() => act(async () => { const r = await api('items.import', { supplierId, tradeId, rows }); toast(t(`انضاف ${r.added} وتعدّل ${r.changed}`, `${r.added} added, ${r.changed} updated`)); await onDone() })}>{t('استورد', 'Import')}</Button></footer>
  </Modal>
}

export function BundlesPage() {
  const { t, tx, money } = useApp()
  const { api, cat, busy, save } = useEditor()
  const [f, set] = useState<Draft<Bundle> | null>(null)
  const up = (p: Partial<Bundle>) => set({ ...f!, ...p })
  return <Page title={t('الباقات', 'Packages')} sub={t('أجهزة بتنباع سوا. الباقات العامة بتطلع بالموقع.', 'Equipment sold together. Public packages appear on the website.')} actions={<Button kind="main" disabled={!cat.data?.items.length || !cat.data.trades.length} onClick={() => set({ name: EMPTY, about: EMPTY, tradeId: cat.data!.trades[0].id, look: 'hub', parts: [{ itemId: cat.data!.items[0].id, qty: 1 }], discountPct: 0, active: true, isPublic: false, rooms: [], effect: 'none' })}><Icon name="plus" />{t('باقة', 'Package')}</Button>}>
    <Loaded from={cat}>{c => c.bundles.length ? <div className="split">{c.bundles.map(b => { const color = c.trades.find(x => x.id === b.tradeId)?.color ?? '#6a7d7b'; return <section key={b.id} className={`panel pack ${b.active ? '' : 'off'}`}><DeviceArt look={b.look} color={color} /><div><h2>{tx(b.name)} {b.isPublic && <Badge tone="good">{t('بالموقع', 'On the site')}</Badge>}{!b.active && <Badge tone="mute">{t('موقوفة', 'Off')}</Badge>}</h2><p className="muted">{b.parts.map(p => isolate(`${p.qty} × ${tx(c.items.find(i => i.id === p.itemId)?.name)}`)).join(t('، ', ', '))}</p>
      <small>{t('أجهزة بـ', 'Equipment')} {money(b.parts.reduce((n, p) => n + (c.items.find(i => i.id === p.itemId)?.price ?? 0) * p.qty, 0))}{b.discountPct > 0 && ` · ${t('توفير', 'saving')} ${b.discountPct}%`}</small></div><Button small onClick={() => set(b)}>{t('تعديل', 'Edit')}</Button></section> })}</div> : <Empty>{t('ضيف أجهزة أول، بعدين اجمعهم بباقة.', 'Add equipment first, then group it into packages.')}</Empty>}</Loaded>
    {f && cat.data && <Modal wide title={tx(f.name) || t('باقة جديدة', 'New package')} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(() => api('bundles.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /><Pick label={t('القسم', 'System')} value={f.tradeId} onChange={tradeId => up({ tradeId })} items={cat.data.trades.map(x => ({ id: x.id, label: tx(x.name) }))} /><NumField label={t('توفير على سعر الأجهزة', 'Saving on the equipment price')} suffix="%" value={f.discountPct} onChange={discountPct => up({ discountPct })} /></div>
      <h3>{t('شو فيها', 'What is in it')}</h3>{f.parts.map((p, i) => <div key={i} className="partrow"><select aria-label={t('الجهاز', 'Item')} value={p.itemId} onChange={e => up({ parts: f.parts.map((x, k) => (k === i ? { ...x, itemId: e.target.value } : x)) })}>{cat.data!.items.map(x => <option key={x.id} value={x.id}>{tx(x.name)} · {x.sku}</option>)}</select><input type="number" min="1" max="999" aria-label={t('العدد', 'Quantity')} value={p.qty} onChange={e => up({ parts: f.parts.map((x, k) => (k === i ? { ...x, qty: Math.max(1, Math.round(Number(e.target.value))) } : x)) })} /><button type="button" className="iconbtn" aria-label={t('حذف', 'Remove')} disabled={f.parts.length < 2} onClick={() => up({ parts: f.parts.filter((_, k) => k !== i) })}><Icon name="close" /></button></div>)}
      <Button small onClick={() => up({ parts: [...f.parts, { itemId: cat.data!.items[0].id, qty: 1 }] })}>{t('زيد جهاز', 'Add item')}</Button>
      <div className="row"><Check label={t('فعّالة', 'Active')} value={f.active} onChange={active => up({ active })} /><Check label={t('ظاهرة بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => up({ isPublic })} /></div>
      {f.isPublic && <><fieldset><legend>{t('بأي غرف بالموقع؟', 'In which rooms on the site?')}</legend><div className="row">{ROOMS.map(r => <Check key={r.id} label={tx(r.name)} value={f.rooms.includes(r.id)} onChange={on => up({ rooms: on ? [...f.rooms, r.id] : f.rooms.filter(x => x !== r.id) })} />)}</div></fieldset><Pick label={t('شو بيطلع بالرسمة لما تنختار', 'What appears in the drawing')} value={f.effect} onChange={effect => up({ effect })} items={EFFECTS.map(id => ({ id, label: tx(EFFECT[id]) }))} /></>}
      <Looks value={f.look} color={cat.data.trades.find(x => x.id === f.tradeId)?.color ?? '#6a7d7b'} onChange={look => up({ look })} /><Foot busy={busy} onClose={() => set(null)} /></form></Modal>}
  </Page>
}

export function RatesPage() {
  const { t, tx, money, me } = useApp()
  const { api, cat, busy, save } = useEditor()
  const [plan, setPlan] = useState<Draft<Plan> | null>(null)
  const [trade, setTrade] = useState<Draft<Trade> | null>(null)
  return <Page title={t('الأجور والقواعد', 'Rates and rules')} sub={t('أجرة الساعة والإضافات بتدخل بسعر كل بند جديد. العروض المحفوظة ما بتتغير.', 'Hourly rates and extras go into every new line. Saved quotes do not change.')}>
    <Loaded from={cat}>{c => <><RatesForm key={me.company!.id} value={c.rates} busy={busy} onSave={r => save(() => api('rates.save', r))} />
      <div className="split"><section className="panel"><div className="row between"><h2>{t('باقات الصيانة', 'Service plans')}</h2><Button small onClick={() => setPlan({ name: EMPTY, about: EMPTY, monthly: 0, cost: 0, visitsPerYear: 1, replyHours: 48, active: true, isPublic: true })}>{t('زيد باقة', 'Add plan')}</Button></div>
        <ul className="feed">{c.plans.map(p => <li key={p.id}><div>{tx(p.name)} {!p.active && <Badge tone="mute">{t('موقوفة', 'Off')}</Badge>}<small>{t(`${p.visitsPerYear} زيارات بالسنة، الرد خلال ${p.replyHours} ساعة`, `${p.visitsPerYear} visits a year, reply within ${p.replyHours} hours`)}</small></div><b>{money(p.monthly)}</b><Button small onClick={() => setPlan(p)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section>
        <section className="panel"><div className="row between"><h2>{t('أقسام الشغل', 'Systems')}</h2><Button small onClick={() => setTrade({ name: EMPTY, color: '#2d7a4f', order: c.trades.length + 1 })}>{t('زيد قسم', 'Add system')}</Button></div>
          <ul className="feed">{c.trades.map(x => <li key={x.id}><i className="dot" style={{ background: x.color }} /><div>{tx(x.name)}</div><Button small onClick={() => setTrade(x)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section></div></>}</Loaded>
    {plan && <Modal title={tx(plan.name) || t('باقة صيانة', 'Service plan')} onClose={() => setPlan(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(() => api('plans.save', plan))) setPlan(null) }}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={plan.name} onChange={name => setPlan({ ...plan, name })} /><TextPair label={t('وصف قصير', 'Short description')} value={plan.about} onChange={about => setPlan({ ...plan, about })} /><MoneyField label={t('السعر بالشهر', 'Price a month')} value={plan.monthly} onChange={monthly => setPlan({ ...plan, monthly })} /><MoneyField label={t('الكلفة بالشهر', 'Cost a month')} value={plan.cost} onChange={cost => setPlan({ ...plan, cost })} /><NumField label={t('زيارات بالسنة', 'Visits a year')} value={plan.visitsPerYear} onChange={n => setPlan({ ...plan, visitsPerYear: Math.round(n) })} /><NumField label={t('الرد خلال', 'Reply within')} suffix={t('ساعة', 'hours')} value={plan.replyHours} onChange={n => setPlan({ ...plan, replyHours: Math.round(n) })} /></div><div className="row"><Check label={t('فعّالة', 'Active')} value={plan.active} onChange={active => setPlan({ ...plan, active })} /><Check label={t('ظاهرة بالموقع', 'Shown on the site')} value={plan.isPublic} onChange={isPublic => setPlan({ ...plan, isPublic })} /></div><Foot busy={busy} onClose={() => setPlan(null)} /></form></Modal>}
    {trade && <Modal title={tx(trade.name) || t('قسم جديد', 'New system')} onClose={() => setTrade(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(() => api('trades.save', trade))) setTrade(null) }}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={trade.name} onChange={name => setTrade({ ...trade, name })} /><TextField label={t('اللون', 'Colour')} type="color" value={trade.color} onChange={color => setTrade({ ...trade, color })} /><NumField label={t('الترتيب', 'Order')} value={trade.order} onChange={n => setTrade({ ...trade, order: Math.max(0, Math.round(n)) })} /></div><Foot busy={busy} onClose={() => setTrade(null)} /></form></Modal>}
  </Page>
}
function RatesForm({ value, busy, onSave }: { value: Rates; busy: boolean; onSave(r: Rates): unknown }) {
  const { t, tx } = useApp()
  const [f, set] = useState(value)
  const up = (p: Partial<Rates>) => set({ ...f, ...p })
  const sum = f.schedule.reduce((n, x) => n + x.pct, 0)
  return <form onSubmit={e => { e.preventDefault(); onSave(f) }}>
    <section className="panel"><h2>{t('أجرة الساعة', 'Hourly rates')}</h2><div className="split">{PHASES.map(p => <fieldset key={p}><legend>{tx(PHASE[p])}</legend><div className="grid2"><MoneyField label={t('للزبون', 'Price')} value={f.labour[p].price} onChange={price => up({ labour: { ...f.labour, [p]: { ...f.labour[p], price } } })} /><MoneyField label={t('كلفتنا', 'Our cost')} value={f.labour[p].cost} onChange={cost => up({ labour: { ...f.labour, [p]: { ...f.labour[p], cost } } })} /></div></fieldset>)}</div>
      <div className="grid2"><NumField label={t('هامش الربح لما القائمة فيها كلفة بس', 'Margin when a list has cost only')} suffix="%" value={f.marginPct} onChange={marginPct => up({ marginPct })} /></div></section>
    <section className="panel"><h2>{t('إضافات على كل بند', 'Extras on every line')}</h2>{f.extras.map((x, i) => { const ch = (p: object) => up({ extras: f.extras.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={x.id} className="grid2 chrow"><TextPair label={t('الاسم', 'Name')} value={x.name} onChange={name => ch({ name })} /><Pick label={t('نسبة من', 'A share of')} value={x.on} onChange={on => ch({ on })} items={[{ id: 'equipment', label: t('سعر الأجهزة', 'Equipment price') }, { id: 'labour', label: t('أجرة الشغل', 'Labour price') }]} /><NumField label={t('للزبون', 'Price')} suffix="%" value={x.pct} onChange={pct => ch({ pct })} /><NumField label={t('كلفتنا', 'Our cost')} suffix="%" value={x.costPct} onChange={costPct => ch({ costPct })} /><Button small kind="danger" onClick={() => up({ extras: f.extras.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button></div> })}
      <Button small onClick={() => up({ extras: [...f.extras, { id: randomId(), name: EMPTY, on: 'equipment', pct: 0, costPct: 0 }] })}>{t('زيد إضافة', 'Add extra')}</Button></section>
    <section className="panel"><h2>{t('جدول الدفعات', 'Payment schedule')}</h2><p className="muted">{t('الدفعة الأولى من الإعدادات. هون بينقسم الباقي.', 'The first payment is in Settings. This splits the balance.')}</p>{f.schedule.map((x, i) => { const ch = (p: object) => up({ schedule: f.schedule.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={i} className="grid2 chrow"><TextPair label={t('الدفعة', 'Payment')} value={x.name} onChange={name => ch({ name })} /><NumField label={t('من الباقي', 'Of the balance')} suffix="%" value={x.pct} onChange={pct => ch({ pct })} /><Pick label={t('بتستحق بمرحلة', 'Due at stage')} value={x.stage} onChange={(stage: OrderStage) => ch({ stage })} items={ORDER_STAGES.map(id => ({ id, label: tx(ORDER[id]) }))} />{f.schedule.length > 1 && <Button small kind="danger" onClick={() => up({ schedule: f.schedule.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button>}</div> })}
      <Button small onClick={() => up({ schedule: [...f.schedule, { name: EMPTY, pct: Math.max(0, 100 - sum), stage: 'installed' }] })}>{t('زيد دفعة', 'Add payment')}</Button>{Math.abs(sum - 100) > 0.001 && <p className="problem">{t(`المجموع ${sum}%، لازم يكون 100%.`, `These add up to ${sum}%. They must make 100%.`)}</p>}</section>
    <div className="savebar"><Button type="submit" kind="main" disabled={busy || Math.abs(sum - 100) > 0.001}>{t('احفظ الأجور والقواعد', 'Save rates and rules')}</Button></div></form>
}

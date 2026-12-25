import { STAGES, type Customer, type Out, type Stage } from '@sys/core'
import { Badge, Button, CopyLink, Empty, Icon, Loaded, Modal, Page, Pick, STAGE, TextField, go, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useState } from 'react'
import type { PrefabMethods } from '../system'
import { defaultDesign } from '../system/engine'
import { measures } from '../system/geometry'
import type { Design } from '../system/input'
import { HouseArt } from './art'
import { Designer } from './designer'
import { RegionField } from './line'
import { useCatalog, useSize } from './parts'
import type { Catalog } from './types'

const contact = ({ id, name, phone, email, address, source, stage }: Customer) => ({ id, name, phone, email, address, source, stage })

/** Customers by stage. A card is dragged, or moved with its own menu on a phone and by keyboard. */
export function PipelinePage() {
  const { t, tx, date, money } = useApp()
  const api = useApi<PrefabMethods>()
  const { act } = useAction()
  const cat = useCatalog()
  const data = useLoad(async () => {
    const [customers, designs, quotes] = await Promise.all([api('customers.list', {}), api('designs.list', {}), api('quotes.list', {})])
    return { customers, designs, quotes }
  }, [])
  const [over, setOver] = useState<Stage | null>(null)
  const move = (c: Customer, stage: Stage) => {
    if (c.stage === stage || !data.data) return
    const before = data.data
    // The card moves at once and goes back if the save fails.
    data.set({ ...before, customers: before.customers.map(x => (x.id === c.id ? { ...x, stage } : x)) })
    void act(() => api('customers.save', { ...contact(c), stage })).then(ok => { if (!ok) void data.reload() })
  }
  return <Page title={t('مسار المبيعات', 'Sales pipeline')} sub={t('اسحب الزبون لمرحلته الجديدة.', 'Drag a customer to their new stage.')} actions={<Button kind="main" onClick={() => go('app-customers-new')}><Icon name="plus" />{t('زبون جديد', 'New customer')}</Button>}>
    <Loaded from={data}>{({ customers, designs, quotes }) => <div className="pipe">{STAGES.map(stage => {
      const here = customers.filter(c => c.stage === stage), worth = here.map(c => quotes.filter(q => q.customerId === c.id && q.state !== 'declined')[0]).filter(q => q !== undefined)
      const cur = worth[0]?.currency, sum = worth.filter(q => q.currency === cur).reduce((n, q) => n + q.total, 0)
      return <section key={stage} className={over === stage ? 'over' : ''} aria-label={tx(STAGE[stage][0])} onDragOver={e => { e.preventDefault(); setOver(stage) }} onDragLeave={() => setOver(o => (o === stage ? null : o))}
        onDrop={e => { e.preventDefault(); setOver(null); const c = customers.find(x => x.id === e.dataTransfer.getData('text/plain')); if (c) move(c, stage) }}>
        <h2>{tx(STAGE[stage][0])} <span>{here.length}</span></h2>{sum > 0 && <small>{money(sum, cur)}</small>}
        {here.map(c => { const d = designs.find(x => x.customerId === c.id), q = quotes.find(x => x.customerId === c.id)
          return <article key={c.id} draggable onDragStart={e => { e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed = 'move' }}>
            {d && cat.data && <HouseArt cat={cat.data} d={d.input} />}<a draggable={false} href={`#app-customer-${c.id}`}>{c.name}</a><small>{q ? `${q.number} · ${money(q.total, q.currency)}` : date(c.createdAt)}</small>
            <select aria-label={`${t('المرحلة', 'Stage')}: ${c.name}`} value={c.stage} onChange={e => move(c, e.target.value as Stage)}>{STAGES.map(s => <option key={s} value={s}>{tx(STAGE[s][0])}</option>)}</select></article> })}
      </section>
    })}</div>}</Loaded>
  </Page>
}

export function DesignsPage() {
  const [, , id] = useRoute()
  return id ? <DesignPage key={id} id={id} /> : <DesignList />
}
function DesignList() {
  const { t, tx, date } = useApp()
  const api = useApi<PrefabMethods>()
  const cat = useCatalog(), list = useLoad(() => api('designs.list', {}), [])
  const { long } = useSize()
  return <Page title={t('التصاميم', 'Designs')} sub={t('اللي حفظوها الزوار والوكلاء والموظفين.', 'Saved by visitors, dealers and staff.')} actions={<Button kind="main" onClick={() => go('app-designs-new')}><Icon name="plus" />{t('تصميم جديد', 'New design')}</Button>}>
    <Loaded from={cat}>{c => <Loaded from={list}>{all => all.length ? <div className="catgrid">{all.map(d => { const model = tx(c.models.find(m => m.id === d.input.modelId)?.name)
      return <a key={d.id} className="designcard" href={`#app-designs-${d.id}`}><HouseArt cat={c} d={d.input} /><b>{d.name || model}</b><span>{model} · {long(d.input.length)} × {long(d.input.width)}</span><small>{date(d.at)}{d.n > 1 && ` · ${d.n} ${t('نسخ', 'versions')}`}</small>
        <span className="row">{d.customer ? <Badge tone="good">{d.customer}</Badge> : <Badge tone="mute">{t('بلا زبون', 'No customer yet')}</Badge>}{d.dealer && <Badge tone="info">{tx(d.dealer)}</Badge>}</span></a> })}</div> : <Empty>{t('أول تصميم بينحفظ من الموقع بيطلع هون.', 'The first design saved on the website shows up here.')}</Empty>}</Loaded>}</Loaded>
  </Page>
}

type Full = Out<PrefabMethods['designs.get']>
function DesignPage({ id }: { id: string }) {
  const api = useApi<PrefabMethods>()
  const cat = useCatalog(), data = useLoad(() => (id === 'new' ? Promise.resolve(null) : api('designs.get', { id })), [id])
  return <Loaded from={cat}>{c => <Loaded from={data}>{d => <DesignEditor cat={c} saved={d} onSaved={next => (d ? data.set(next) : go(`app-designs-${next.id}`))} />}</Loaded>}</Loaded>
}
function DesignEditor({ cat, saved, onSaved }: { cat: Catalog; saved: Full | null; onSaved(d: Full): void }) {
  const { t, tx, me, money, installed, date } = useApp()
  const api = useApi<PrefabMethods>()
  const { busy, act } = useAction()
  const last = saved?.versions.at(-1)
  const [n, setN] = useState(last?.n ?? 0)
  const [d, setD] = useState<Design>(() => last?.input ?? defaultDesign(cat, cat.models.find(m => m.active)!.id))
  const [name, setName] = useState(saved?.name ?? '')
  const [asking, setAsking] = useState(false)
  const price = useLoad(() => api('quotes.price', { input: d }), [d])
  const base = saved?.versions.find(v => v.n === n)?.input, changed = JSON.stringify(base) !== JSON.stringify(d) || name !== (saved?.name ?? '')
  const save = async () => { const next = await api('designs.save', { id: saved?.id, name, input: d }); setN(next.versions.at(-1)!.n); onSaved(next); return next }
  const m2 = measures(d)
  return <Page title={name || tx(cat.models.find(m => m.id === d.modelId)?.name)} sub={<a href="#app-designs">{t('كل التصاميم', 'All designs')}</a>} actions={<>
    {saved && installed && <CopyLink hash={`site-${me.company!.slug}-direct-${saved.id}`} label={t('انسخ رابط التصميم', 'Copy design link')} />}
    {saved?.quoteId && <Button onClick={() => go(`app-quote-${saved.quoteId}`)}>{t('افتح العرض', 'Open the quote')}</Button>}
    <Button disabled={busy || !changed} onClick={() => act(save, t('انحفظت نسخة جديدة', 'Saved as a new version'))}>{t('احفظ نسخة', 'Save version')}</Button>
    <Button kind="main" disabled={busy || !price.data || price.data.problems.length > 0} onClick={() => setAsking(true)}>{t('اعمل عرض سعر', 'Make a quote')}</Button></>}>
    {saved && saved.versions.length > 1 && <div className="chips versions">{saved.versions.map(v => <button key={v.n} type="button" aria-pressed={v.n === n} title={date(v.at)} onClick={() => { setN(v.n); setD(v.input) }}>{t('نسخة', 'Version')} {v.n} · {v.by || t('الزبون', 'Customer')}</button>)}</div>}
    <Designer key={n} cat={cat} value={d} onChange={setD} foot={<div className="pricebar3"><div aria-live="polite"><strong>{price.data ? money(price.data.unitPrice) : '…'}</strong><small>{t('الأرضية', 'Floor')} {m2.floor} m² · {t('الجدران', 'Walls')} {m2.walls} m² · {t('السقف', 'Roof')} {m2.roof} m²</small></div></div>} />
    <div className="grid2 belowdesign"><TextField label={t('اسم التصميم', 'Design name')} value={name} maxLength={80} onChange={setName} /><RegionField regions={cat.regions} value={d.regionId} onChange={regionId => setD({ ...d, regionId })} /></div>
    {asking && <AskCustomer start={saved?.customerId ?? ''} busy={busy} onClose={() => setAsking(false)} onPick={customerId => act(async () => { const design = changed || !saved ? await save() : saved; go(`app-quote-${(await api('designs.quote', { id: design.id, customerId })).id}`) })} />}
  </Page>
}
function AskCustomer({ start, busy, onPick, onClose }: { start: string; busy: boolean; onPick(id: string): void; onClose(): void }) {
  const { t } = useApp()
  const api = useApi()
  const list = useLoad(() => api('customers.list', {}), [])
  const [id, setId] = useState(start)
  return <Modal title={t('لمين العرض؟', 'Who is the quote for?')} onClose={onClose}><Loaded from={list}>{all => <form onSubmit={e => { e.preventDefault(); onPick(id) }}><Pick label={t('الزبون', 'Customer')} value={id} onChange={setId} items={[{ id: '', label: t('اختار', 'Choose') }, ...all.map(c => ({ id: c.id, label: c.name }))]} /><p><a href="#app-customers-new">{t('زبون جديد', 'New customer')}</a></p><footer className="row end"><Button type="submit" kind="main" disabled={busy || !id}>{t('اعمل العرض', 'Make the quote')}</Button></footer></form>}</Loaded></Modal>
}

import { dayOf, type Out } from '@sys/core'
import { Check, Loaded, MoneyField, NumField, Pick, TextField, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import { useState } from 'react'
import type { SmartMethods } from '../system'
import { NO_HOURS, PHASE, PHASES, type Catalog, type Hours, type Look, type Phase } from '../system/catalog'
import type { LineInput } from '../system/input'
import { DeviceArt } from './art'

export type PublicCatalog = Out<SmartMethods['site.catalog']>
/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<unknown> }>()
export const forgetCatalog = () => cache.clear()
const once = <T,>(key: string, load: () => Promise<T>) => {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 30_000) return hit.data as Promise<T>
  const data = load()
  cache.set(key, { at: Date.now(), data })
  data.catch(() => cache.delete(key))
  return data
}
export function useCatalog() {
  const api = useApi<SmartMethods>()
  const { me } = useApp()
  const key = `user ${me.user?.id}`
  return useLoad(() => once(key, () => api('catalog.get', {})), [key])
}
export function usePublicCatalog(slug: string) {
  const api = useApi<SmartMethods>()
  return useLoad(() => once(`site ${slug}`, () => api('site.catalog', { slug })), [slug])
}
const GREY = '#6a7d7b'
const plain = (i: LineInput): Look => (i.type === 'plan' ? 'plan' : 'work')
function StaffPicture({ input }: { input: LineInput }) {
  const { data } = useCatalog()
  const x = input.type === 'item' ? data?.items.find(y => y.id === input.itemId) : input.type === 'bundle' ? data?.bundles.find(y => y.id === input.bundleId) : undefined
  const trade = x?.tradeId ?? ('tradeId' in input ? input.tradeId : '')
  return <DeviceArt look={x?.look ?? plain(input)} color={data?.trades.find(t => t.id === trade)?.color ?? GREY} />
}
function PublicPicture({ input, slug }: { input: LineInput; slug: string }) {
  const { data } = usePublicCatalog(slug)
  const x = data?.art[input.type === 'item' ? input.itemId : input.type === 'bundle' ? input.bundleId : '']
  const trade = x?.tradeId ?? ('tradeId' in input ? input.tradeId : '')
  return <DeviceArt look={x?.look ?? plain(input)} color={data?.trades.find(t => t.id === trade)?.color ?? GREY} />
}
export const LinePicture = ({ input, slug }: { input: unknown; slug?: string }) => slug ? <PublicPicture input={input as LineInput} slug={slug} /> : <StaffPicture input={input as LineInput} />

export function HoursFields({ value, onChange }: { value: Hours; onChange(h: Hours): void }) {
  const { t, tx } = useApp()
  return <div className="grid4">{PHASES.map(p => <NumField key={p} label={tx(PHASE[p])} suffix={t('س', 'h')} value={value[p]} onChange={x => onChange({ ...value, [p]: Math.max(0, x) })} />)}</div>
}
export const usePhases = () => { const { tx } = useApp(); return PHASES.map(id => ({ id, label: tx(PHASE[id]) })) }

type Kind = LineInput['type']
export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, tx, has, money } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [q, setQ] = useState('')
  const [trade, setTrade] = useState('')
  const phases = usePhases()
  return <Loaded from={cat}>{c => {
    const kinds: [Kind, string, boolean][] = [['bundle', t('باقة جاهزة', 'Package'), c.bundles.some(b => b.active)], ['item', t('جهاز', 'Equipment'), c.items.some(i => i.active)], ['work', t('ساعات عمل', 'Labour'), true], ['plan', t('باقة صيانة', 'Service plan'), c.plans.some(p => p.active)], ['custom', t('بند حر', 'Free line'), true]]
    const start = (k: Kind) => { if (k !== v.type) onChange(blank(c, k, t)) }
    const trades = [{ id: '', label: t('بلا قسم', 'No system') }, ...c.trades.map(x => ({ id: x.id, label: tx(x.name) }))]
    const has2 = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase())
    const list = v.type === 'bundle' ? c.bundles.filter(b => (b.active || b.id === v.bundleId) && has2(`${b.name.ar} ${b.name.en}`)).map(b => ({ ...b, note: tx(b.about), price: null as number | null }))
      : v.type === 'item' ? c.items.filter(i => (i.active || i.id === v.itemId) && has2(`${i.name.ar} ${i.name.en} ${i.brand} ${i.sku}`)).map(i => ({ ...i, note: `${i.brand} ${i.sku}`, price: i.price as number | null })) : []
    const chosen = v.type === 'item' ? c.items.find(i => i.id === v.itemId) : undefined
    return <>
      <div className="chips kinds">{kinds.map(([k, label, on]) => <button key={k} type="button" disabled={!on} aria-pressed={v.type === k} onClick={() => start(k)}>{label}</button>)}</div>
      {(v.type === 'bundle' || v.type === 'item') && <>
        <div className="finder"><input type="search" aria-label={t('دوّر بالكتالوج', 'Search the catalog')} placeholder={t('دوّر بالاسم أو الموديل', 'Search name or model')} value={q} onChange={e => setQ(e.target.value)} />
          <select aria-label={t('القسم', 'System')} value={trade} onChange={e => setTrade(e.target.value)}><option value="">{t('كل الأقسام', 'All systems')}</option>{c.trades.map(x => <option key={x.id} value={x.id}>{tx(x.name)}</option>)}</select></div>
        <div className="results" role="group" aria-label={t('الكتالوج', 'Catalog')}>{list.filter(x => !trade || x.tradeId === trade).map(x => <button key={x.id} type="button" aria-pressed={x.id === (v.type === 'item' ? v.itemId : v.bundleId)} onClick={() => onChange(v.type === 'item' ? { ...v, itemId: x.id, hours: null } : { ...v, bundleId: x.id })}>
          <DeviceArt look={x.look} color={c.trades.find(y => y.id === x.tradeId)?.color ?? GREY} /><span><b>{tx(x.name)}</b><small>{x.note}</small></span>{x.price !== null && <em>{money(x.price)}</em>}</button>)}
          {!list.length && <p className="muted">{t('ما في شي بهالاسم.', 'Nothing by that name.')}</p>}</div></>}
      {v.type === 'item' && <><Check label={t('الجهاز عند الزبون، علينا الشغل بس', 'The customer has the equipment, we only do the work')} value={v.owned} onChange={owned => onChange({ ...v, owned })} />
        <Check label={t('ساعات عمل خاصة بهالبند', 'Different labour hours for this line')} value={v.hours !== null} onChange={on => onChange({ ...v, hours: on ? chosen?.hours ?? NO_HOURS : null })} />
        {v.hours && <HoursFields value={v.hours} onChange={hours => onChange({ ...v, hours })} />}</>}
      {v.type === 'work' && <div className="grid2"><TextField label={t('شو الشغل؟', 'What is the work?')} value={v.title} onChange={title => onChange({ ...v, title })} /><Pick label={t('نوع العمل', 'Kind of work')} value={v.phase} onChange={(phase: Phase) => onChange({ ...v, phase })} items={phases} /><NumField label={t('الساعات', 'Hours')} value={v.hours} onChange={hours => onChange({ ...v, hours })} /><Pick label={t('القسم', 'System')} value={v.tradeId} onChange={tradeId => onChange({ ...v, tradeId })} items={trades} /></div>}
      {v.type === 'plan' && <div className="grid2"><Pick label={t('الباقة', 'Plan')} value={v.planId} onChange={planId => onChange({ ...v, planId })} items={c.plans.filter(p => p.active || p.id === v.planId).map(p => ({ id: p.id, label: `${tx(p.name)} · ${money(p.monthly)}` }))} /><NumField label={t('عدد الشهور', 'Months')} value={v.months} onChange={n => onChange({ ...v, months: Math.max(1, Math.round(n)) })} /></div>}
      {v.type === 'custom' && <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}<Pick label={t('القسم', 'System')} value={v.tradeId} onChange={tradeId => onChange({ ...v, tradeId })} items={trades} /></div>}
    </>
  }}</Loaded>
}
function blank(c: Catalog, k: Kind, t: (ar: string, en: string) => string): LineInput {
  if (k === 'bundle') return { type: k, bundleId: c.bundles.find(b => b.active)?.id ?? '' }
  if (k === 'item') return { type: k, itemId: c.items.find(i => i.active)?.id ?? '', owned: false, hours: null }
  if (k === 'plan') return { type: k, planId: c.plans.find(p => p.active)?.id ?? '', months: 12 }
  if (k === 'work') return { type: k, title: t('برمجة إضافية', 'Extra programming'), phase: 'program', hours: 1, tradeId: '' }
  return { type: k, title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0, tradeId: '' }
}
export async function newInput(call: RawCall): Promise<LineInput> {
  const c = (await call('catalog.get', {})) as Catalog
  return blank(c, c.bundles.some(b => b.active) ? 'bundle' : c.items.some(i => i.active) ? 'item' : 'work', ar => ar)
}
export const today = () => dayOf(new Date())

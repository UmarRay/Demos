import type { Order, Text } from '@sys/core'
import { Badge, Button, Empty, Loaded, Page, Rows, Sheet, go, useApi, useApp, useLoad, useRoute, UNIT_NAMES } from '@sys/ui'
import { fromMm } from '@sys/core'
import { useMemo } from 'react'
import type { Catalog, Color, Material } from '../system/catalog'
import { planCounter } from '../system/engine'
import type { CounterInput, LineInput, Spot } from '../system/input'
import { nest, type Placed } from '../system/nest'
import { useWidth } from './board'
import { partName } from './line'
import { SlabSheet, type Cutting } from './slabs'
import { useCatalog, usePhoto } from './stone'

interface Group { key: string; material: Material; color: Color; thickness: number; items: Cutting[]; placed: Placed[]; slabs: number; apart: number; usedPct: number; left: number }
/** Everything in an order that comes from one stone, cut together. Pieces placed by hand on a line keep their spot. */
function groupsOf(order: Order, cat: Catalog, tx: (t: Text) => string): Group[] {
  const groups = new Map<string, { i: CounterInput; items: Cutting[]; hand: Record<string, Spot>; apart: number }>()
  order.lines.forEach((l, n) => {
    const i = l.input as LineInput, m = i.type === 'counter' && cat.materials.find(x => x.id === i.materialId)
    if (i.type !== 'counter' || !m) return
    const key = `${i.materialId} ${i.colorId} ${i.thickness}`
    const g = groups.get(key) ?? { i, items: [], hand: {}, apart: 0 }
    groups.set(key, g)
    const plan = planCounter(m, i, cat.fixtures, cat.rates)
    for (let copy = 0; copy < l.qty; copy++) {
      for (const part of plan.parts) {
        const id = `${n}.${copy}.${part.key}`, spot = i.layout[part.key]
        g.items.push({ key: id, part, piece: i.pieces[part.piece], name: `${n + 1}${l.qty > 1 ? `/${copy + 1}` : ''} ${partName(tx, part.kind, part.piece, i.pieces.length > 1)}` })
        if (spot) g.hand[id] = { ...spot, slab: spot.slab + g.apart }
      }
      g.apart += plan.slabs
    }
  })
  return [...groups].map(([key, g]) => {
    const material = cat.materials.find(m => m.id === g.i.materialId)!, color = material.colors.find(c => c.id === g.i.colorId) ?? material.colors[0]
    const got = nest(g.items.map(x => ({ key: x.key, w: x.part.w, h: x.part.h })), { w: material.slabW, h: material.slabH, gap: cat.rates.gap, trim: cat.rates.trim, rotate: material.rotate }, g.hand)
    const used = g.items.reduce((n, x) => n + (x.part.w * x.part.h) / 1e6, 0), all = (got.slabs * material.slabW * material.slabH) / 1e6
    return { key, material, color, thickness: g.i.thickness, items: g.items, placed: got.placed, slabs: got.slabs, apart: g.apart, usedPct: all ? (used / all) * 100 : 0, left: all - used }
  }).filter(g => g.color)
}

function CutGroup({ g }: { g: Group }) {
  const { t, tx, settings } = useApp()
  const photo = usePhoto(g.material, g.color)
  const [box, px] = useWidth<HTMLDivElement>()
  const unit = settings!.unit
  const rows = g.items.map(x => ({ ...x, at: g.placed.find(p => p.key === x.key) })).sort((a, b) => (a.at?.slab ?? 99) - (b.at?.slab ?? 99))
  return <section className="cutgroup"><h2>{tx(g.material.name)} {tx(g.color.name)} · {g.thickness} {t('مم', 'mm')}</h2>
    <p>{t('ألواح', 'Slabs')}: <b>{g.slabs}</b> · {t('مستعمل', 'used')} {Math.round(g.usedPct)}% · {t('باقي', 'left over')} {g.left.toFixed(1)} m² {g.apart > g.slabs && <Badge tone="good">{t('وفّرنا ألواح:', 'Slabs saved:')} {g.apart - g.slabs}</Badge>}</p>
    <div ref={box}><SlabSheet items={g.items} placed={g.placed} slabs={g.slabs} material={g.material} color={g.color} photo={photo} unit={unit} px={px} /></div>
    <Rows head={[t('القطعة', 'Piece'), t('اللوح', 'Slab'), `${t('القياس', 'Size')} (${tx(UNIT_NAMES[unit])})`]} rows={rows} empty={null} cells={r => [r.name, r.at ? r.at.slab + 1 : '–', <bdi key="s" dir="ltr">{fromMm(r.part.w, unit)} × {fromMm(r.part.h, unit)}</bdi>]} /></section>
}
function Cut({ order }: { order: Order }) {
  const { t, tx } = useApp()
  const cat = useCatalog()
  return <Loaded from={cat}>{c => <Groups order={order} cat={c} empty={t('ما في رسومات حجر بهالطلب.', 'This order has no stone drawings.')} tx={tx} />}</Loaded>
}
function Groups({ order, cat, empty, tx }: { order: Order; cat: Catalog; empty: string; tx(t: Text): string }) {
  const { lang } = useApp()
  const groups = useMemo(() => groupsOf(order, cat, tx), [order, cat, lang]) // eslint-disable-line
  return groups.length ? <>{groups.map(g => <CutGroup key={g.key} g={g} />)}</> : <Empty>{empty}</Empty>
}

/** Which slabs to cut for an order. Opened from the order, or from the list of open orders here. */
export function CuttingPage() {
  const { t, date } = useApp()
  const api = useApi()
  const id = useRoute()[2]
  const orders = useLoad(() => api('orders.list', {}), [])
  if (id) return <OneOrder key={id} id={id} />
  return <Page title={t('خطة القص', 'Cutting plan')} sub={t('كل قطع الطلب مع بعضها على أقل عدد ألواح.', 'All the pieces of an order together, on as few slabs as possible.')}><Loaded from={orders}>{list => <section className="panel"><Rows head={[t('الطلب', 'Order'), t('الزبون', 'Customer'), t('التسليم', 'Due')]} rows={list.filter(o => o.stage !== 'installed')} open={o => `app-cutting-${o.id}`} cells={o => [o.number, o.customer, date(o.due)]} empty={<Empty>{t('ما في طلبات مفتوحة.', 'No open orders.')}</Empty>} /></section>}</Loaded></Page>
}
function OneOrder({ id }: { id: string }) {
  const { t, date } = useApp()
  const api = useApi()
  const data = useLoad(() => api('orders.get', { id }), [id])
  return <Loaded from={data}>{({ order, customer }) => <Page title={`${t('خطة القص', 'Cutting plan')} ${order.number}`} sub={`${customer.name} · ${t('التسليم', 'Due')} ${date(order.due)}`} actions={<><Button onClick={() => go(`app-order-${id}`)}>{t('الطلب', 'Order')}</Button><Button kind="main" onClick={() => go(`print-cutting-${id}`)}>{t('ورقة القص', 'Cutting sheet')}</Button></>}><Cut order={order} /></Page>}</Loaded>
}
export function PrintCutting({ id }: { id: string }) {
  const { t, date } = useApp()
  const api = useApi()
  const data = useLoad(() => api('orders.get', { id }), [id])
  return <Loaded from={data}>{({ order, customer }) => <Sheet title={t('ورقة القص', 'Cutting sheet')} number={order.number} date={order.createdAt} to={[customer.name, `${t('التسليم', 'Due')} ${date(order.due)}`]} back={`app-cutting-${id}`}><Cut order={order} /></Sheet>}</Loaded>
}

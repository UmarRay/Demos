import type { Order } from '@sys/core'
import { Button, Empty, Loaded, ORDER, Page, Rows, Sheet, go, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import type { StandMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { planDxf } from '../system/dxf'
import type { LineInput } from '../system/input'
import { useCatalog } from './fields'
import { PlanDrawing, Schedule } from './plan'
import { Snap, VIEW_NAMES } from './stage'
import { modelOf } from './three/model'

const standsOf = (o: Order) => o.lines.flatMap(l => { const i = l.input as LineInput; return i.type === 'stand' ? [{ line: l, input: i }] : [] })
/** Technical drawings of approved stands, for the people who build them. No money anywhere. */
export function DrawingsPage() {
  const { t, tx, date } = useApp()
  const api = useApi<StandMethods>()
  const id = useRoute()[2]
  const cat = useCatalog()
  const list = useLoad(() => api('orders.list', {}), [])
  if (id) return <Drawing id={id} cat={cat} />
  return <Page title={t('المخططات الفنية', 'Technical drawings')} sub={t('لكل ستاند وافق عليه الزبون.', 'For every stand a customer approved.')}><Loaded from={list}>{all => <Rows rows={all.filter(o => standsOf(o).length)} open={o => `app-drawings-${o.id}`} head={[t('الطلب', 'Order'), t('الزبون', 'Customer'), t('المعرض', 'Show'), t('التسليم', 'Due'), t('المرحلة', 'Stage')]}
    cells={o => [o.number, o.customer, standsOf(o).map(s => s.input.event).filter(Boolean).join(t('، ', ', ')), date(o.due), tx(ORDER[o.stage])]} empty={<Empty>{t('بتطلع المخططات لما يوافق أول زبون.', 'Drawings appear when the first customer approves.')}</Empty>} />}</Loaded></Page>
}
function Drawing({ id, cat }: { id: string; cat: ReturnType<typeof useCatalog> }) {
  const { t, date, installed } = useApp()
  const api = useApi<StandMethods>()
  const data = useLoad(() => api('orders.get', { id }), [id])
  return <Loaded from={data}>{({ order: o, customer }) => <Loaded from={cat}>{c => <Page title={<>{o.number}</>} sub={<>{customer.name} · {t('التسليم', 'Due')} {date(o.due)}</>} actions={<><Button onClick={() => go(`app-order-${id}`)}>{t('الطلب', 'Order')}</Button><Button onClick={() => go(`print-drawing-${id}`)}>{installed ? t('طباعة أو PDF', 'Print or PDF') : t('نسخة الطباعة', 'Print view')}</Button></>}><Sheets o={o} cat={c} files /></Page>}</Loaded>}</Loaded>
}
function Sheets({ o, cat, files }: { o: Order; cat: Catalog; files?: boolean }) {
  const { t, tx, installed } = useApp()
  const save = (i: LineInput & { type: 'stand' }, n: number) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([planDxf(i.design, modelOf(cat, i.design).plan)], { type: 'image/vnd.dxf' })); a.download = `${o.number}-${n + 1}.dxf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  return <>{standsOf(o).map(({ line, input }, n) => { const model = modelOf(cat, input.design); return <section key={line.id} className="panel tech"><div className="row between"><h2>{tx(line.calc.title)}{line.qty > 1 && ` × ${line.qty}`}</h2>{files && installed && <Button small onClick={() => save(input, n)}>{t('نزّل المخطط DXF', 'Save plan as DXF')}</Button>}</div>
    <PlanDrawing model={model} /><Schedule model={model} cat={cat} />
    <div className="views">{(['front', 'left', 'top'] as const).map(v => <figure key={v}><Snap model={model} view={v} w={720} h={450} /><figcaption>{tx(VIEW_NAMES[v])}</figcaption></figure>)}</div>
    <dl className="facts">{line.calc.specs.map((s, i) => <div key={i} className="contents"><dt>{tx(s.label)}</dt><dd>{tx(s.value)}</dd></div>)}</dl>{line.note && <p>{line.note}</p>}</section> })}</>
}
export function PrintDrawing({ id }: { id: string }) {
  const { t, date } = useApp()
  const api = useApi<StandMethods>()
  const cat = useCatalog()
  const data = useLoad(() => api('orders.get', { id }), [id])
  return <Loaded from={data}>{({ order: o, customer }) => <Loaded from={cat}>{c => <Sheet title={t('المخططات الفنية', 'Technical drawings')} number={o.number} date={o.createdAt} to={[customer.name, `${t('التسليم', 'Due')} ${date(o.due)}`]} back={`app-drawings-${id}`}><Sheets o={o} cat={c} /></Sheet>}</Loaded>}</Loaded>
}

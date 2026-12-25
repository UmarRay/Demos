import type { Text } from '@sys/core'
import { Badge, Button, Empty, Icon, Loaded, ORDER, Page, Rows, Sheet, go, linkTo, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import type { WindowMethods } from '../system'
import { STATIONS, type Progress, type Station } from '../system/catalog'
import { jobsOf, piecesOf, planBars, type BarPlan, type Job } from '../system/cutting'
import type { LineInput } from '../system/input'
import { LineDrawing, LinePicture } from './line'

const T = (ar: string, en: string): Text => ({ ar, en })
const STEP: Record<Station, Text> = { cut: T('انقص', 'Cut'), joined: T('تجمّع', 'Joined'), glazed: T('تزجّج', 'Glazed'), checked: T('انفحص', 'Checked') }
const unitsOf = (jobs: Job[]) => jobs.flatMap(j => Array.from({ length: j.qty }, (_, n) => ({ key: `${j.lineId}.${n + 1}`, label: j.qty > 1 ? `${j.label}-${n + 1}` : j.label, job: j })))
const share = (jobs: Job[], p?: Progress) => { const all = unitsOf(jobs).length * STATIONS.length, live = new Set(unitsOf(jobs).map(u => u.key)); return all ? Object.entries(p?.done ?? {}).reduce((n, [k, d]) => n + (live.has(k) ? d.length : 0), 0) / all : 0 }

export function Qr({ text }: { text: string }) {
  const d = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let path = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`; return { n, path } }, [text])
  return <svg className="qr" viewBox={`-2 -2 ${d.n + 4} ${d.n + 4}`} role="img" aria-label="QR"><path d={`M-2 -2h${d.n + 4}v${d.n + 4}h${-d.n - 4}z`} fill="#fff" /><path d={d.path} fill="#000" shapeRendering="crispEdges" /></svg>
}

export function ProductionPage() { const id = useRoute()[2]; return id ? <JobPage id={id} key={id} /> : <Jobs /> }
function Jobs() {
  const { t, tx, date } = useApp()
  const api = useApi<WindowMethods>()
  const data = useLoad(async () => { const [orders, progress] = await Promise.all([api('orders.list', {}), api('production.list', {})]); return { orders, progress } }, [])
  return <Page title={t('الورشة', 'Workshop')} sub={t('خطة القص والزجاج والملصقات لكل طلب، بلا أسعار.', 'Cut plan, glass and labels for every order, without prices.')}><Loaded from={data}>{({ orders, progress }) => {
    const open = orders.filter(o => o.stage !== 'installed')
    return <section className="panel"><Rows head={[t('الطلب', 'Order'), t('الزبون', 'Customer'), t('القطع', 'Units'), t('المرحلة', 'Stage'), t('التقدّم', 'Progress'), t('التسليم', 'Due')]} rows={open} open={o => `app-production-${o.id}`} empty={<Empty>{t('ما في طلبات مفتوحة.', 'No open orders.')}</Empty>}
      cells={o => { const jobs = jobsOf(o.lines), k = share(jobs, progress[o.id]); return [o.number, o.customer, unitsOf(jobs).length, tx(ORDER[o.stage]), <span className="meter"><i style={{ inlineSize: `${k * 100}%` }} /><b>{Math.round(k * 100)}%</b></span>, date(o.due)] }} /></section> }}</Loaded></Page>
}

function useJob(id: string) {
  const api = useApi<WindowMethods>()
  return useLoad(async () => { const [o, p] = await Promise.all([api('orders.get', { id }), api('production.get', { orderId: id })]); return { ...o, ...p, jobs: jobsOf(o.order.lines) } }, [id])
}
const TABS = [['units', T('القطع', 'Units')], ['cut', T('خطة القص', 'Cut plan')], ['glass', T('الزجاج', 'Glass')], ['store', T('المواد من المستودع', 'Materials')]] as const
function JobPage({ id }: { id: string }) {
  const { t, tx, date, installed } = useApp()
  const api = useApi<WindowMethods>()
  const scanned = useRoute()[3]
  const data = useJob(id)
  const { busy, act } = useAction()
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('units')
  return <Loaded from={data}>{({ order: o, customer, jobs, progress, needs }) => {
    const units = unitsOf(jobs), one = scanned && units.some(u => u.key === scanned)
    const mark = (unit: string, station: Station, on: boolean) => act(async () => { await api('production.mark', { orderId: id, unit, station, on }); await data.reload() })
    const short = needs.filter(n => n.have < n.need)
    return <Page title={<>{o.number} <Badge tone="info">{tx(ORDER[o.stage])}</Badge></>} sub={`${customer.name} · ${t('التسليم', 'Due')} ${date(o.due)}`} actions={<><Button onClick={() => go(`print-labels-${id}`)}>{t('ملصقات القطع', 'Unit labels')}</Button><Button onClick={() => go(`print-cutplan-${id}`)}>{t('ورقة القص', 'Cutting sheet')}</Button><Button onClick={() => go(`app-order-${id}`)}>{t('الطلب', 'Order')}</Button></>}>
      {!jobs.length ? <Empty>{t('ما في شبابيك تتصنّع بهالطلب.', 'This order has nothing to make.')}</Empty> : <>
        <div className="chips tabbar" role="group" aria-label={t('أقسام الشغل', 'Job sections')}>{TABS.map(([k, name]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{tx(name)}{k === 'store' && short.length > 0 && !progress.issued ? ` (${short.length}!)` : ''}</button>)}</div>
        {tab === 'units' && <>{one && <div className="notice"><p>{t('فتحت هالقطعة من الملصق.', 'Opened from its label.')}</p><Button small onClick={() => go(`app-production-${id}`)}>{t('كل القطع', 'All units')}</Button></div>}
          <div className="units">{units.filter(u => !one || u.key === scanned).map(u => { const line = o.lines.find(l => l.id === u.job.lineId)!, had = progress.done[u.key] ?? [], i = line.input as LineInput; return <article key={u.key} className="panel unit"><LinePicture input={line.input} /><div><h3><bdi>{u.label}</bdi> · {line.room || tx(line.calc.title)}</h3>{i.type === 'unit' && <small><bdi>{i.width} × {i.height}</bdi> {t('مم', 'mm')} · {u.job.make.kg} {t('كغ', 'kg')}</small>}
            <div className="stations">{STATIONS.map(s => { const on = had.includes(s); return <button key={s} type="button" disabled={busy} aria-pressed={on} onClick={() => mark(u.key, s, !on)}>{on && <Icon name="check" />}{tx(STEP[s])}</button> })}</div></div>{one && <LineDrawing input={line.input} on="factory" />}</article> })}</div></>}
        {tab === 'cut' && <CutPlan jobs={jobs} csv={installed ? o.number : undefined} />}
        {tab === 'glass' && <section className="panel"><h2>{t('قائمة الزجاج', 'Glass list')}</h2><GlassTable jobs={jobs} /></section>}
        {tab === 'store' && <section className="panel"><div className="row between"><h2>{t('شو بياخد من المستودع', 'What it takes from stock')}</h2>{progress.issued ? <Badge tone="good">{t('انسحب من المستودع', 'Taken from stock')}</Badge> : <Button kind="main" disabled={busy || short.length > 0} onClick={() => act(async () => { await api('production.issue', { orderId: id }); await data.reload() }, t('انسحبت المواد', 'Materials taken'))}>{t('اسحب المواد', 'Take materials')}</Button>}</div>
          {short.length > 0 && !progress.issued && <p className="problem">{t(`مواد ناقصة: ${short.length}. استلمها من صفحة المستودع أول.`, `Short materials: ${short.length}. Receive them on the stock page first.`)}</p>}
          <Rows head={[t('الكود', 'Code'), t('المادة', 'Material'), t('المطلوب', 'Needed'), ...(progress.issued ? [] : [t('الموجود', 'In stock')])]} rows={needs} empty={null} cells={n => [<bdi>{n.code}</bdi>, tx(n.name), `${n.need} × ${n.unit === 'bar' ? t('بار', 'bar') : t('طقم', 'kit')}`, ...(progress.issued ? [] : [n.have < n.need ? <Badge tone="bad">{n.have}</Badge> : n.have])]} /></section>}</>}
    </Page> }}</Loaded>
}

function Bars({ plan: p }: { plan: BarPlan }) {
  const { t, tx } = useApp()
  // Bars cut the same way are drawn once.
  const same = [...Map.groupBy(p.bars, b => b.pieces.map(x => x.len + x.ends).join()).values()]
  return <section className="cutgroup"><header><h3>{tx(p.name)} <bdi>{p.code}</bdi></h3><p>{tx(p.colorName)}{tx(p.colorName) && ' · '}{p.bars.length} × {p.bar / 1000} {t('م', 'm')} · {t('هدر', 'offcuts')} {p.waste}%</p></header>
    {same.map((g, i) => <div key={i} className="barrow" dir="ltr"><b>{g.length > 1 && `${g.length}×`}</b><div className="bar">{g[0].pieces.map((x, n) => <span key={n} style={{ flexGrow: x.len }} data-ends={x.ends} title={g.map(b => b.pieces[n].unit).join(', ')}><i>{x.len}</i><small>{g.length > 1 ? '' : x.unit}</small></span>)}{g[0].left > 0 && <em style={{ flexGrow: g[0].left }}>{g[0].left > 350 ? g[0].left : ''}</em>}</div></div>)}
    {p.bars.some(b => b.left < 0) && <p className="problem">{t('في قطعة أطول من البار، لازم وصلة أو طلب خاص.', 'A piece is longer than the bar: join it or order it to length.')}</p>}</section>
}
const angle = (e: string) => e.split('/').map(x => `${x}°`).join(' / ')
function CutPlan({ jobs, csv, paper }: { jobs: Job[]; csv?: string; paper?: boolean }) {
  const { t, tx } = useApp()
  const plans = planBars(piecesOf(jobs)), bars = plans.reduce((n, p) => n + p.bars.length, 0), waste = plans.length ? 100 * (1 - plans.reduce((n, p) => n + p.used, 0) / plans.reduce((n, p) => n + p.bars.length * p.bar, 0)) : 0
  const save = () => {
    const rows = [['code', 'colour', 'bar', 'unit', 'length_mm', 'ends'], ...plans.flatMap(p => p.bars.flatMap((b, n) => b.pieces.map(x => [p.code, p.color, n + 1, x.unit, x.len, x.ends])))]
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([rows.map(r => r.map(c => (/^[=+@-]|[",\n]/.test(String(c)) ? `"${String(c).replace(/^([=+@-])/, "'$1").replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')], { type: 'text/csv' })), download: `${csv}-cut.csv` })
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <div className={paper ? '' : 'panel'}><div className="row between"><p>{t(`عدد البارات ${bars}، هدر ${waste.toFixed(1)}%. الأطوال بالمليمتر مع حساب المنشار.`, `Bars: ${bars}, ${waste.toFixed(1)}% offcuts. Lengths in millimetres, saw cut included.`)}</p>{csv && <Button small onClick={save}>{t('نزّل CSV للمنشار', 'Download CSV for the saw')}</Button>}</div>
    {plans.map(p => <Bars key={`${p.code}${p.color}`} plan={p} />)}
    <details open={paper}><summary>{t('قائمة القطع لكل شباك', 'Piece list by unit')}</summary><table className="mini"><thead><tr><th>{t('القطعة', 'Unit')}</th><th>{t('البروفيل', 'Profile')}</th><th>{t('الطول', 'Length')}</th><th>{t('الزاوية', 'Ends')}</th><th>{t('العدد', 'Qty')}</th></tr></thead><tbody>{jobs.flatMap(j => [...Map.groupBy(j.make.pieces, x => `${x.code}${x.len}${x.ends}`).values()].map((g, n) => <tr key={`${j.lineId}${n}`}><td><bdi>{j.label}</bdi></td><td>{tx(g[0].name)} <bdi>{g[0].code}</bdi></td><td>{g[0].len}</td><td><bdi>{angle(g[0].ends)}</bdi></td><td>{g.length * j.qty}</td></tr>))}</tbody></table></details></div>
}
function GlassTable({ jobs }: { jobs: Job[] }) {
  const { t, tx } = useApp()
  const rows = jobs.flatMap(j => [...Map.groupBy(j.make.panes, x => `${x.code}|${x.w}|${x.h}`).values()].map(g => ({ j, x: g[0], n: g.length * j.qty })))
  return <table className="mini"><thead><tr><th>{t('القطعة', 'Unit')}</th><th>{t('النوع', 'Type')}</th><th>{t('عرض × ارتفاع (مم)', 'Width × height (mm)')}</th><th>{t('العدد', 'Qty')}</th><th>{t('وزن اللوح', 'Weight each')}</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td><bdi>{r.j.label}</bdi></td><td>{tx(r.x.name)} <bdi>{r.x.code}</bdi></td><td><bdi>{r.x.w} × {r.x.h}</bdi></td><td>{r.n}</td><td>{r.x.kg} {t('كغ', 'kg')}</td></tr>)}</tbody></table>
}

export function PrintCutPlan({ id }: { id: string }) {
  const { t, date } = useApp()
  const data = useJob(id)
  return <Loaded from={data}>{({ order: o, customer, jobs }) => <Sheet title={t('ورقة القص', 'Cutting sheet')} number={o.number} date={o.createdAt} to={[customer.name, `${t('التسليم', 'Due')} ${date(o.due)}`]} back={`app-production-${id}`}><CutPlan jobs={jobs} paper /><h2>{t('الزجاج', 'Glass')}</h2><GlassTable jobs={jobs} /></Sheet>}</Loaded>
}
/** One label per unit. Scanning it opens that unit on a phone, where its stations are ticked. */
export function PrintLabels({ id }: { id: string }) {
  const { t, tx, date } = useApp()
  const data = useJob(id)
  return <Loaded from={data}>{({ order: o, customer, jobs }) => <Sheet title={t('ملصقات القطع', 'Unit labels')} number={o.number} date={o.createdAt} to={[customer.name, t('امسح الكود لتفتح القطعة وتعلّم مرحلتها.', 'Scan a code to open the unit and tick its stage.')]} back={`app-production-${id}`}>
    <div className="labels">{unitsOf(jobs).map(u => { const l = o.lines.find(x => x.id === u.job.lineId)!, i = l.input as LineInput; return <div key={u.key} className="label"><Qr text={linkTo(`app-production-${id}-${u.key}`)} /><div><b><bdi>{o.number} / {u.label}</bdi></b><span>{l.room || tx(l.calc.title)}</span>{i.type === 'unit' && <span><bdi>{i.width} × {i.height}</bdi> {t('مم', 'mm')} · {u.job.make.kg} {t('كغ', 'kg')}</span>}<span>{customer.name} · {date(o.due)}</span></div></div> })}</div></Sheet>}</Loaded>
}

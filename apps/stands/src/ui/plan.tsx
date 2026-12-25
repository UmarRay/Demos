import { useApp } from '@sys/ui'
import { m as metres } from '../system/engine'
import type { Catalog } from '../system/catalog'
import type { Model } from './three/model'

/** The floor plan to scale, with sizes and a number on every piece. The back of the stand is at the top. */
export function PlanDrawing({ model, small }: { model: Model; small?: boolean }) {
  const { t } = useApp()
  const { design: d, plan } = model
  const pad = small ? 200 : Math.max(900, Math.max(d.width, d.depth) * 0.13), k = Math.max(d.width, d.depth) / 100
  const wall = 100
  const label = (x: number, y: number, text: string, turn?: boolean) => <text x={x} y={y} fontSize={k * 3.4} textAnchor="middle" dominantBaseline="middle" direction="ltr" transform={turn ? `rotate(-90 ${x} ${y})` : undefined}>{text}</text>
  const open = { back: !plan.walls.back, left: !plan.walls.left, right: !plan.walls.right }
  return <svg className="plan" viewBox={`${-pad} ${-pad} ${d.width + pad * 2} ${d.depth + pad * 2}`} role="img" aria-label={t(`مخطط أرضي ${metres(d.width)} × ${metres(d.depth)} م`, `Floor plan ${metres(d.width)} × ${metres(d.depth)} m`)}>
    <rect width={d.width} height={d.depth} className="floor" />
    {!small && <g className="gridlines">{Array.from({ length: Math.floor(d.width / 1000) }, (_, i) => <path key={`x${i}`} d={`M${(i + 1) * 1000} 0v${d.depth}`} />)}{Array.from({ length: Math.floor(d.depth / 1000) }, (_, i) => <path key={`z${i}`} d={`M0 ${(i + 1) * 1000}h${d.width}`} />)}</g>}
    {plan.pieces.map((p, i) => <g key={i} className={`piece ${p.shape}`}>{p.shape === 'plant' || p.shape === 'table' ? <ellipse cx={p.x + p.w / 2} cy={p.z + p.d / 2} rx={p.w / 2} ry={p.d / 2} /> : <rect x={p.x} y={p.z} width={p.w} height={p.d} rx={k * 0.4} />}{!small && label(p.x + p.w / 2, p.z + p.d / 2, String(i + 1))}</g>)}
    <g className="walls">{!open.back && <rect width={d.width} height={wall} />}{!open.left && <rect width={wall} height={d.depth} />}{!open.right && <rect x={d.width - wall} width={wall} height={d.depth} />}</g>
    <path className="aisle" d={`M0 ${d.depth}h${d.width}${open.right ? `v${-d.depth}` : ''}${open.left ? `M0 ${d.depth}v${-d.depth}` : ''}${open.back ? `M0 0h${d.width}` : ''}`} />
    {!small && <g className="dims"><path d={`M0 ${d.depth + pad * 0.4}h${d.width}M0 ${d.depth + pad * 0.25}v${pad * 0.3}M${d.width} ${d.depth + pad * 0.25}v${pad * 0.3}M${-pad * 0.4} 0v${d.depth}M${-pad * 0.55} 0h${pad * 0.3}M${-pad * 0.55} ${d.depth}h${pad * 0.3}`} />{label(d.width / 2, d.depth + pad * 0.7, `${metres(d.width)} m`)}{label(-pad * 0.72, d.depth / 2, `${metres(d.depth)} m`, true)}</g>}
  </svg>
}
/** What each number on the plan is. */
export function Schedule({ model, cat }: { model: Model; cat: Catalog }) {
  const { t, tx } = useApp()
  return <table className="mini"><thead><tr><th>#</th><th>{t('القطعة', 'Piece')}</th><th>{t('عرض × عمق × ارتفاع (م)', 'Width × depth × height (m)')}</th><th>{t('بُعدها عن الشمال والخلف (م)', 'From the left and back (m)')}</th></tr></thead>
    <tbody>{model.plan.pieces.map((p, i) => <tr key={i}><td>{i + 1}</td><td>{tx(cat.items.find(x => x.id === p.itemId)?.name)}</td><td dir="ltr">{metres(p.w)} × {metres(p.d)} × {metres(p.h)}</td><td dir="ltr">{metres(p.x)}, {metres(p.z)}</td></tr>)}</tbody></table>
}

import { useApp } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { Wall } from '../system/catalog'
import type { Design } from '../system/input'
import { FloorPlan } from './plan'
import type { Angle, Place, View } from './scene'
import type { Catalog, Unit } from './types'

const ANGLES: { id: Angle; ar: string; en: string }[] = [{ id: 'corner', ar: 'زاوية', en: 'Corner' }, { id: 'front', ar: 'قدّام', en: 'Front' }, { id: 'back', ar: 'ورا', en: 'Back' }]
const PLACE: { id: Place; ar: string; en: string; hex: string }[] = [{ id: 'grass', ar: 'مرج', en: 'Meadow', hex: '#8fb06a' }, { id: 'sand', ar: 'رمل', en: 'Sand', hex: '#dcc190' }, { id: 'snow', ar: 'تلج', en: 'Snow', hex: '#eef3f6' }]
export type Mode = 'out' | 'in' | 'plan'

/** The big picture: outside in 3D, inside without the roof, or the floor plan. */
export function Stage({ cat, d, unit, mode, setMode, selected = null, bad, onSelect, onChange }: {
  cat: Catalog; d: Design; unit?: Unit; mode: Mode; setMode(m: Mode): void; selected?: string | null; bad?: Set<string>; onSelect?(id: string | null): void; onChange?(d: Design, done: boolean): void
}) {
  const { t } = useApp()
  const host = useRef<HTMLDivElement>(null), view = useRef<View | null>(null)
  const [ready, setReady] = useState(false), [broken, setBroken] = useState(false)
  const [place, setPlace] = useState<Place>('grass')
  // The 3D view keeps its first callbacks, so they read the newest values from here.
  const now = useRef({ d, onSelect, onChange })
  now.current = { d, onSelect, onChange }
  const solid = mode !== 'plan'
  useEffect(() => {
    if (!solid) return
    let live = true
    import('./scene').then(({ createView }) => {
      if (!live || !host.current) return
      view.current = createView(host.current, {
        select: id => now.current.onSelect?.(id),
        drag: (id: string, wall: Wall, at: number, done: boolean) => { const { d, onChange } = now.current; onChange?.({ ...d, openings: d.openings.map(o => (o.id === id ? { ...o, wall, at } : o)) }, done) },
      })
      setReady(true)
    }).catch(() => { if (live) setBroken(true) })
    return () => { live = false; view.current?.dispose(); view.current = null; setReady(false) }
  }, [solid])
  useEffect(() => { if (ready) view.current?.show(cat, d, { inside: mode === 'in', selected, bad: bad ?? new Set(), place }) }, [ready, cat, d, mode, selected, bad, place])
  const plan = mode === 'plan' || broken
  return <div className={`stage3 ${plan ? 'paperish' : ''}`}>
    {plan ? <div className="planbox">{broken && <p className="muted">{t('جهازك ما بيدعم العرض ثلاثي الأبعاد، فهاد المخطط بداله.', 'This device cannot show 3D, so here is the plan instead.')}</p>}<FloorPlan cat={cat} d={d} unit={unit} selected={selected} bad={bad} onSelect={onSelect} onChange={onChange} /></div>
      : <div ref={host} className="view3d" role="img" aria-label={t('التصميم بشكل ثلاثي الأبعاد', 'The design in 3D')}>{!ready && <p className="loading" role="status">{t('عم نجهّز العرض…', 'Preparing the view…')}</p>}</div>}
    <div className="modes" role="group" aria-label={t('طريقة العرض', 'View')}>{([['out', t('من برّا', 'Outside')], ['in', t('من جوّا', 'Inside')], ['plan', t('المخطط', 'Floor plan')]] as [Mode, string][]).map(([id, l]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{l}</button>)}</div>
    {!plan && <div className="turns"><div role="group" aria-label={t('زاوية النظر', 'Viewing angle')}>{ANGLES.map(a => <button key={a.id} type="button" onClick={() => view.current?.turn(a.id)}>{t(a.ar, a.en)}</button>)}</div>
      <div role="group" aria-label={t('المكان', 'Setting')}>{PLACE.map(p => <button key={p.id} type="button" className="dot" aria-pressed={place === p.id} aria-label={t(p.ar, p.en)} title={t(p.ar, p.en)} onClick={() => setPlace(p.id)}><i style={{ background: p.hex }} /></button>)}</div></div>}
  </div>
}

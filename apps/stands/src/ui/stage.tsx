import { Button, Icon, useAction, useApp } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import { PlanDrawing } from './plan'
import { MAIN_VIEWS, type Model, type View } from './three/model'
import type { Viewer } from './three/view'

/** The drawing code loads once, the first time a stand is shown. */
const load = () => import('./three/view')

const pictures = new Map<string, Promise<string>>()
function still(m: Model, view: View, w: number, h: number) {
  const key = JSON.stringify([m, view, w, h])
  let p = pictures.get(key)
  if (!p) {
    if (pictures.size > 150) pictures.delete(pictures.keys().next().value!)
    p = load().then(x => x.snapshot(m, view, w, h))
    p.catch(() => pictures.delete(key))
    pictures.set(key, p)
  }
  return p
}
/** A still picture of a stand. Where 3D is not available it shows the floor plan. */
export function Snap({ model, view = 'left', w = 480, h = 320, alt = '' }: { model: Model; view?: View; w?: number; h?: number; alt?: string }) {
  const [src, set] = useState<string | null>('')
  const key = JSON.stringify([model, view, w, h])
  useEffect(() => { let live = true; still(model, view, w, h).then(s => { if (live) set(s) }, () => { if (live) set(null) }); return () => { live = false } }, [key]) // eslint-disable-line
  if (src === null) return <PlanDrawing model={model} small />
  return src ? <img className="snap" src={src} width={w} height={h} alt={alt} /> : <span className="snap wait" style={{ aspectRatio: `${w} / ${h}` }} />
}

export const VIEW_NAMES = {
  left: { ar: 'من الشمال', en: 'From the left' }, front: { ar: 'من قدّام', en: 'Front' }, right: { ar: 'من اليمين', en: 'From the right' }, eye: { ar: 'بعين الزائر', en: 'Visitor’s eye' }, top: { ar: 'من فوق', en: 'From above' },
}
export interface StageHandle { picture(width?: number): string }
/** The live stand: turn it, step through the views, walk in, watch it go up, pull it apart. */
export function Stage({ model, watermark = '', name = 'stand', pieces, onReady, exports }: { model: Model; watermark?: string; name?: string; pieces?: string[]; onReady?(h: StageHandle): void; exports?: boolean }) {
  const { t, tx, toast } = useApp()
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<Viewer>(null)
  const latest = useRef(model)
  latest.current = model
  const [state, set] = useState<'wait' | 'on' | 'off'>('wait')
  const [view, setView] = useState<View | null>('left')
  const [playing, setPlaying] = useState<'walk' | 'build' | null>(null)
  const [apart, setApart] = useState(false)
  const { busy, act } = useAction()
  const key = JSON.stringify(model)
  useEffect(() => {
    let live = true
    load().then(async ({ Viewer }) => {
      if (!live) return
      const v = new Viewer(canvas.current!)
      viewer.current = v
      await v.show(latest.current)
      if (live) { set('on'); onReady?.({ picture: w => v.picture('', w) }) }
    }).catch(e => { console.error(e); if (live) set('off') })
    // Losing the drawing surface happens once per canvas, so a new mount gets a new canvas through its key.
    return () => { live = false; viewer.current?.dispose(); viewer.current = null }
  }, []) // eslint-disable-line
  useEffect(() => { if (state === 'on') void viewer.current?.show(model) }, [key]) // eslint-disable-line
  if (state === 'off') return <div className="stage3d flat"><PlanDrawing model={model} /><p>{t('جهازك ما بيدعم العرض ثلاثي الأبعاد، هاد المخطط.', 'Your device cannot show 3D, so here is the plan.')}</p></div>
  const see = (v: View) => { setView(v); viewer.current?.goTo(v) }
  const play = (kind: 'walk' | 'build') => { if (playing) return viewer.current?.stop(); setPlaying(kind); setView(null); viewer.current?.start(kind, () => setPlaying(null)) }
  const save = (data: Blob | string, ext: string) => { const a = document.createElement('a'); a.href = typeof data === 'string' ? data : URL.createObjectURL(data); a.download = `${name}.${ext}`; a.click(); if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  const on = state === 'on'
  return <figure className="stage3d">
    <div className="canvas" onPointerDown={() => setView(null)}><canvas ref={canvas} role="img" aria-label={t('الستاند بثلاثة أبعاد، اسحب لتلفّ حواليه', 'The stand in 3D. Drag to turn around it')} />{!on && <p className="loading" role="status">{t('عم نبني الستاند…', 'Setting up the stand…')}</p>}{watermark && <span className="mark">{watermark}</span>}</div>
    <figcaption>
      <div className="chips" role="group" aria-label={t('الزوايا', 'Views')}>{MAIN_VIEWS.map(v => <button key={v} type="button" disabled={!on} aria-pressed={view === v} onClick={() => see(v)}>{tx(VIEW_NAMES[v])}</button>)}
        {pieces && pieces.length > 0 && <select aria-label={t('قرّب على قطعة', 'Look closely at a piece')} disabled={!on} value={view?.startsWith('piece') ? view : ''} onChange={e => see(e.target.value as View)}><option value="" disabled>{t('قرّب على…', 'Look closely at…')}</option>{pieces.map((p, i) => <option key={i} value={`piece${i}`}>{p}</option>)}</select>}</div>
      <div className="chips" role="group" aria-label={t('شوفه بطريقة تانية', 'Other ways to look')}>
        <button type="button" disabled={!on || playing === 'build'} aria-pressed={playing === 'walk'} onClick={() => play('walk')}>{playing === 'walk' ? t('وقّف الجولة', 'Stop the walk') : t('ادخل بجولة', 'Walk in')}</button>
        <button type="button" disabled={!on || playing === 'walk'} aria-pressed={playing === 'build'} onClick={() => play('build')}>{playing === 'build' ? t('وقّف', 'Stop') : t('كيف بينبنى', 'Watch it go up')}</button>
        <button type="button" disabled={!on} aria-pressed={apart} onClick={() => { see('left'); viewer.current?.setExplode(!apart); setApart(!apart) }}>{t('طبقاته', 'Layers')}</button>
      </div>
      {exports && <div className="row"><Button small disabled={!on} onClick={() => save(viewer.current!.picture(watermark), 'jpg')}><Icon name="upload" />{t('نزّل صورة', 'Save picture')}</Button>
        <Button small disabled={!on || busy || !!playing} onClick={() => { setPlaying('walk'); void act(async () => save(await viewer.current!.record('walk').catch(() => { throw { code: 'video' } }), 'webm')).finally(() => setPlaying(null)); toast(t('عم نسجّل الجولة، 11 ثانية', 'Recording the walk, 11 seconds')) }}>{t('نزّل فيديو الجولة', 'Save walk video')}</Button>
        <Button small disabled={!on || busy} onClick={() => act(async () => save(await viewer.current!.model3d(), 'glb'))}>{t('نزّل مجسّم 3D', 'Save 3D model')}</Button></div>}
    </figcaption>
  </figure>
}

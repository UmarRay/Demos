import { Button, useApp } from '@sys/ui'
import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react'
import { CarArt, type CarLook } from './art'
import { brush, lasso, recolor, wand, type Film, type Mask, type Pixels } from './photo'

type Tool = 'wand' | 'lasso' | 'brush' | 'eraser' | 'logo'
interface Logo { img: HTMLImageElement; x: number; y: number; size: number; turn: number }
export interface PhotoHandle {
  /** The finished picture as a small JPEG, or nothing before a photo is chosen. */
  picture(): string | null
  /** The untouched photo, for an AI picture service. */
  original(): string | null
}
const MAX = 1000
/** JPEG that stays within what the server accepts. */
function jpeg(c: HTMLCanvasElement) {
  for (const q of [0.86, 0.74, 0.6, 0.45]) { const s = c.toDataURL('image/jpeg', q); if (s.length < 480_000) return s }
  return c.toDataURL('image/jpeg', 0.3)
}
export async function readLogo(file: File, max = 400) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}
const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src })

/** The customer's own photo with the chosen films on it. area says which marks the tools change. */
export function PhotoStudio({ area, film, vlt, sample, onReady, onShown, ref }: { area: 'body' | 'glass'; film: Film | null; vlt: number | null; sample: CarLook; onReady?(on: boolean): void; onShown?(): void; ref?: Ref<PhotoHandle> }) {
  const { t, toast } = useApp()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawn = useRef<HTMLDivElement>(null)
  const src = useRef<Pixels | null>(null)
  const plain = useRef<HTMLCanvasElement | null>(null)
  const masks = useRef<{ body: Mask; glass: Mask }>({ body: new Uint8Array(), glass: new Uint8Array() })
  const past = useRef<{ area: 'body' | 'glass'; mask: Mask }[]>([]), future = useRef<typeof past.current>([])
  const line = useRef<[number, number][]>([])
  const held = useRef(false)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [tool, setTool] = useState<Tool>('wand')
  const [tol, setTol] = useState(46)
  const [width, setWidth] = useState(26)
  const [zoom, setZoom] = useState(1)
  const [before, setBefore] = useState(false)
  const [logos, setLogos] = useState<Logo[]>([])
  const [tick, setTick] = useState(0)
  const redraw = () => setTick(n => n + 1)

  const paint = (clean = false) => {
    const c = canvas.current, s = src.current
    if (!c || !s) return
    const g = c.getContext('2d')!
    const px = before && !clean ? s.data : recolor(s, masks.current.body, film, masks.current.glass, vlt)
    g.putImageData(new ImageData(new Uint8ClampedArray(px), s.width, s.height), 0, 0)
    if (!before || clean) for (const l of logos) { g.save(); g.translate(l.x, l.y); g.rotate((l.turn * Math.PI) / 180); const h = (l.size * l.img.height) / l.img.width; g.drawImage(l.img, -l.size / 2, -h / 2, l.size, h); g.restore() }
    if (clean) return
    const p = line.current
    if (p.length > 1) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = '#ff6a3d'; g.lineWidth = 3; g.stroke() }
  }
  useEffect(() => { const f = requestAnimationFrame(() => paint()); return () => cancelAnimationFrame(f) }, [tick, film?.color, film?.finish, film?.clear, vlt, before, logos, size]) // eslint-disable-line
  useImperativeHandle(ref, () => ({
    picture() { if (!src.current) return null; paint(true); const out = jpeg(canvas.current!); paint(); return out },
    original: () => (plain.current ? jpeg(plain.current) : null),
  }))

  const start = (img: CanvasImageSource, iw: number, ih: number, ground = '#fff') => {
    const k = Math.min(1, MAX / Math.max(iw, ih)), w = Math.round(iw * k), h = Math.round(ih * k)
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.fillStyle = ground; g.fillRect(0, 0, w, h) // JPEG would turn see-through areas black
    g.drawImage(img, 0, 0, w, h)
    src.current = g.getImageData(0, 0, w, h)
    plain.current = c
    masks.current = { body: new Uint8Array(w * h), glass: new Uint8Array(w * h) }
    past.current = []; future.current = []
    setLogos([]); setZoom(1); setBefore(false); setSize({ w, h }); redraw(); onReady?.(true); onShown?.()
  }
  const open = async (file?: File) => {
    if (!file) return
    try { const b = await createImageBitmap(file); start(b, b.width, b.height) } catch { toast(t('ما قدرنا نفتح هالصورة، جرّب JPG أو PNG', 'Could not open this picture. Try a JPG or PNG'), true) }
  }
  const useSample = async () => {
    const svg = drawn.current!.querySelector('svg')!.cloneNode(true) as SVGElement
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', '1000'); svg.setAttribute('height', '426')
    try { start(await loadImg(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`), 1000, 426, '#0e5a64') } catch { toast(t('ما قدرنا نفتح هالصورة', 'Could not open this picture'), true) }
  }
  const keep = () => { past.current.push({ area, mask: masks.current[area].slice() }); if (past.current.length > 25) past.current.shift(); future.current = [] }
  const swap = (from: typeof past.current, to: typeof past.current) => { const s = from.pop(); if (!s) return; to.push({ area: s.area, mask: masks.current[s.area].slice() }); masks.current[s.area] = s.mask; redraw() }
  const spot = (e: PointerEvent): [number, number] => { const b = canvas.current!.getBoundingClientRect(); return [((e.clientX - b.left) * size!.w) / b.width, ((e.clientY - b.top) * size!.h) / b.height] }
  const dab = (x: number, y: number) => { brush(masks.current[area], size!.w, size!.h, x, y, width, tool === 'eraser' ? 0 : 255); redraw() }
  const down = (e: PointerEvent) => {
    const [x, y] = spot(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (tool === 'logo') { held.current = logos.length > 0; return }
    keep()
    if (tool === 'wand') { wand(src.current!, masks.current[area], x, y, tol); redraw(); return }
    held.current = true
    if (tool === 'lasso') line.current = [[x, y]]
    else { line.current = [[x, y]]; dab(x, y); line.current = [] }
  }
  const last = useRef<[number, number] | null>(null)
  const move = (e: PointerEvent) => {
    if (!held.current) return
    const [x, y] = spot(e)
    if (tool === 'logo') setLogos(l => l.map((o, i) => (i === l.length - 1 ? { ...o, x, y } : o)))
    else if (tool === 'lasso') { line.current.push([x, y]); redraw() }
    else {
      const [px, py] = last.current ?? [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / (width / 2)))
      for (let i = 1; i <= n; i++) brush(masks.current[area], size!.w, size!.h, px + ((x - px) * i) / n, py + ((y - py) * i) / n, width, tool === 'eraser' ? 0 : 255)
      last.current = [x, y]; redraw()
    }
  }
  const up = () => {
    if (held.current && tool === 'lasso') { lasso(masks.current[area], size!.w, size!.h, line.current, 255); redraw() }
    held.current = false; line.current = []; last.current = null
  }
  const addLogo = async (file?: File) => {
    if (!file || !size) return
    try { const img = await loadImg(await readLogo(file)); setLogos([...logos, { img, x: size.w / 2, y: size.h / 2, size: size.w / 5, turn: 0 }].slice(-5)); setTool('logo') } catch { toast(t('ما قدرنا نفتح هالصورة', 'Could not open this picture'), true) }
  }
  const top = logos.at(-1)
  const tweak = (p: Partial<Logo>) => setLogos(logos.map((o, i) => (i === logos.length - 1 ? { ...o, ...p } : o)))
  const marked = size ? masks.current[area].some(Boolean) : false
  const TOOLS: [Tool, string][] = [['wand', t('نقرة ذكية', 'Tap to pick')], ['lasso', t('ارسم حدود', 'Draw around')], ['brush', t('فرشاة', 'Brush')], ['eraser', t('محّاية', 'Eraser')]]

  return <div className="photo">
    <div ref={drawn} hidden><CarArt scene look={sample} /></div>
    {!size ? <div className="photopick" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void open(e.dataTransfer.files[0]) }}>
      <h2>{t('جرّب اللون على صورة سيارتك', 'Try it on a photo of your car')}</h2><p>{t('من أي زاوية. الصورة بتضل على جهازك لحد ما تبعت الطلب.', 'Any angle works. The photo stays on your device until you send a request.')}</p>
      <div className="row"><label className="btn main">{t('اختار صورة', 'Choose a photo')}<input type="file" accept="image/*" onChange={e => { void open(e.target.files?.[0]); e.target.value = '' }} /></label><Button onClick={() => void useSample()}>{t('جرّب على رسمة', 'Try a drawn sample')}</Button></div></div>
      : <>
        <div className="photoview"><canvas ref={canvas} width={size.w} height={size.h} style={{ width: `${zoom * 100}%`, touchAction: 'none' }} className={tool} aria-label={t('صورة السيارة، انقر على الدهان', 'Car photo, tap the paint')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /></div>
        <div className="phototools"><div className="chips" role="group" aria-label={t('أدوات التحديد', 'Marking tools')}>{TOOLS.map(([id, l]) => <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}>{l}</button>)}
          <button type="button" disabled={!past.current.length} onClick={() => swap(past.current, future.current)}>{t('تراجع', 'Undo')}</button><button type="button" disabled={!future.current.length} onClick={() => swap(future.current, past.current)}>{t('إعادة', 'Redo')}</button><button type="button" aria-pressed={before} onClick={() => setBefore(!before)}>{t('قبل', 'Before')}</button></div>
          <div className="sliders">
            {tool === 'wand' && <label><span>{t('مدى الالتقاط', 'Reach')}</span><input id="photo-reach" type="range" min="12" max="110" value={tol} onChange={e => setTol(Number(e.target.value))} /></label>}
            {(tool === 'brush' || tool === 'eraser') && <label><span>{t('حجم الفرشاة', 'Brush size')}</span><input id="photo-brush" type="range" min="4" max="90" value={width} onChange={e => setWidth(Number(e.target.value))} /></label>}
            {tool === 'logo' && top && <><label><span>{t('حجم الشعار', 'Logo size')}</span><input id="photo-logo" type="range" min="20" max={size.w} value={top.size} onChange={e => tweak({ size: Number(e.target.value) })} /></label><label><span>{t('ميلان', 'Turn')}</span><input id="photo-turn" type="range" min="-180" max="180" value={top.turn} onChange={e => tweak({ turn: Number(e.target.value) })} /></label></>}
            <label><span>{t('تكبير', 'Zoom')}</span><input id="photo-zoom" type="range" min="1" max="4" step="0.25" value={zoom} onChange={e => setZoom(Number(e.target.value))} /></label></div>
          <p className="hint">{!marked ? (area === 'glass' ? t('انقر على كل شباك بدك تظلله.', 'Tap each window you want tinted.') : t('انقر على دهان السيارة، وكرّر على كل قطعة. الفرشاة والمحّاية للتفاصيل.', 'Tap the paint, once per panel. Use the brush and eraser for details.')) : t('تلوين تقريبي على جهازك، مو صورة ذكاء اصطناعي.', 'An approximate recolour made on your device, not an AI picture.')}</p>
          <div className="row"><label className="btn small">{t('ضيف شعار', 'Add a logo')}<input type="file" accept="image/*" onChange={e => { void addLogo(e.target.files?.[0]); e.target.value = '' }} /></label>{top && <Button small kind="quiet" onClick={() => setLogos(logos.slice(0, -1))}>{t('شيل آخر شعار', 'Remove last logo')}</Button>}
            <Button small kind="quiet" onClick={() => { keep(); masks.current[area].fill(0); redraw() }} disabled={!marked}>{t('امسح التحديد', 'Clear marks')}</Button><Button small kind="quiet" onClick={() => { src.current = null; plain.current = null; setSize(null); onReady?.(false) }}>{t('صورة تانية', 'Another photo')}</Button></div></div>
      </>}
  </div>
}

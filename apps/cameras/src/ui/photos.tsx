import { Button, Empty, Modal, Pick, TextField, useAction, useApi, useApp } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { CameraMethods } from '../system'
import type { Floor, Photo } from '../system/survey'
import { readPicture, toJpeg } from './data'
import type { Loaded as Data } from './editor'

/** Draws on a photo with a thick pen before it is saved. */
function Marker({ picture, onReady }: { picture: HTMLCanvasElement; onReady(c: HTMLCanvasElement): void }) {
  const { t } = useApp()
  const ref = useRef<HTMLCanvasElement>(null)
  const pen = useRef<{ x: number; y: number } | null>(null)
  const [color, setColor] = useState('#e5231b')
  const reset = () => ref.current!.getContext('2d')!.drawImage(picture, 0, 0)
  useEffect(() => { reset(); onReady(ref.current!) }, []) // eslint-disable-line
  const at = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); return { x: ((e.clientX - b.left) * picture.width) / b.width, y: ((e.clientY - b.top) * picture.height) / b.height } }
  return <div className="marker"><canvas ref={ref} width={picture.width} height={picture.height} aria-label={t('ارسم عالصورة', 'Draw on the photo')}
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pen.current = at(e) }} onPointerUp={() => { pen.current = null }} onPointerCancel={() => { pen.current = null }}
    onPointerMove={e => { if (!pen.current) return; const c = ref.current!.getContext('2d')!, p = at(e); c.strokeStyle = color; c.lineWidth = Math.max(4, picture.width / 160); c.lineCap = 'round'; c.beginPath(); c.moveTo(pen.current.x, pen.current.y); c.lineTo(p.x, p.y); c.stroke(); pen.current = p }} />
    <div className="row"><span className="muted">{t('علّم بإصبعك وين بينحط الجهاز', 'Mark where the device goes with your finger')}</span>{[['#e5231b', t('أحمر', 'Red')], ['#ffd400', t('أصفر', 'Yellow')], ['#1d4ed8', t('أزرق', 'Blue')]].map(([c, name]) => <button key={c} type="button" className="ink" style={{ background: c }} aria-label={name} aria-pressed={color === c} onClick={() => setColor(c)} />)}<Button small onClick={reset}>{t('امسح الرسم', 'Clear drawing')}</Button></div></div>
}
export function PhotosTab({ data, floors, before, reload }: { data: Data; floors: Floor[]; before(): Promise<boolean>; reload(): Promise<void> }) {
  const { t, date } = useApp()
  const api = useApi<CameraMethods>()
  const { busy, act } = useAction()
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null)
  const drawn = useRef<HTMLCanvasElement | null>(null)
  const [f, set] = useState({ deviceId: '', note: '' })
  const [big, setBig] = useState<Photo | null>(null)
  const devices = floors.flatMap(x => x.devices)
  const label = (id: string) => devices.find(d => d.id === id)?.label
  const { id } = data.survey
  return <section className="panel"><div className="row between"><h2>{t('صور الموقع', 'Site photos')}</h2><label className="btn main">{t('صوّر أو اختار صورة', 'Take or choose a photo')}<input className="hiddenfile" type="file" accept="image/*" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void act(async () => { setPicture(await readPicture(file, 1400)); set({ deviceId: '', note: '' }) }) }} /></label></div>
    {data.photos.length ? <ul className="gallery">{data.photos.map(p => <li key={p.id}><button type="button" onClick={() => setBig(p)}><img src={p.data} alt={p.note || t('صورة من الموقع', 'Site photo')} loading="lazy" /></button><div>{label(p.deviceId) && <b>{label(p.deviceId)}</b>} {p.note}<small>{p.by} · {date(p.at)}</small></div></li>)}</ul> : <Empty>{t('صوّر الأماكن الصعبة وعلّم عليها وين بينحط الجهاز.', 'Photograph the tricky spots and mark where each device goes.')}</Empty>}
    {picture && <Modal wide title={t('صورة جديدة', 'New photo')} onClose={() => setPicture(null)}><Marker picture={picture} onReady={c => { drawn.current = c }} />
      <div className="grid2"><Pick label={t('لأي جهاز؟', 'For which device?')} value={f.deviceId} onChange={deviceId => set({ ...f, deviceId })} items={[{ id: '', label: t('صورة عامة', 'General photo') }, ...devices.map(d => ({ id: d.id, label: d.label }))]} /><TextField label={t('الشرح', 'Caption')} value={f.note} maxLength={200} onChange={note => set({ ...f, note })} /></div>
      <footer className="row end"><Button onClick={() => setPicture(null)}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy} onClick={() => act(async () => { await before(); await api('photos.add', { id, ...f, data: toJpeg(drawn.current!), plan: false }); setPicture(null); await reload() }, t('انحفظت الصورة', 'Photo saved'))}>{t('احفظ الصورة', 'Save photo')}</Button></footer></Modal>}
    {big && <Modal wide title={[label(big.deviceId), big.note].filter(Boolean).join(' · ') || t('صورة من الموقع', 'Site photo')} onClose={() => setBig(null)}><img className="bigphoto" src={big.data} alt={big.note} /><footer className="row end"><Button kind="danger" disabled={busy} onClick={() => act(async () => { await api('photos.remove', { id, photoId: big.id }); setBig(null); await reload() }, t('انحذفت', 'Deleted'))}>{t('احذف الصورة', 'Delete photo')}</Button></footer></Modal>}
  </section>
}

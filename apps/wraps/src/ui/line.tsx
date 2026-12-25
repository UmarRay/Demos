import { Button, Check, Field, Loaded, MoneyField, NumberBox, Pick, TextField, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import { useRef, useState } from 'react'
import type { WrapMethods } from '../system'
import { partsOf, type CarModel, type Catalog, type Film, type Part, type Service } from '../system/catalog'
import { FINISH, PART, SERVICE, advise, coveredParts, defaultInput } from '../system/engine'
import type { CarInput, LineInput } from '../system/input'
import { CarArt, type CarLook } from './art'
import { PhotoStudio, type PhotoHandle } from './photostudio'

/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<Catalog> }>()
const photos = new Map<string, Promise<string | null>>()
export const forgetCatalog = () => cache.clear()
export function useCatalog(slug?: string) {
  const api = useApi<WrapMethods>()
  const { me } = useApp()
  const key = slug ? `site ${slug}` : `user ${me.user?.id}`
  return useLoad(() => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < 30_000) return hit.data
    const data = slug ? api('site.catalog', { slug }) : api('catalog.get', {})
    cache.set(key, { at: Date.now(), data })
    data.catch(() => cache.delete(key))
    return data
  }, [key])
}
export function usePhoto(id: string) {
  const api = useApi<WrapMethods>()
  return useLoad(() => {
    if (!id) return Promise.resolve(null)
    const hit = photos.get(id) ?? api('site.photo', { id }).then(p => p.image, () => null) // a removed picture falls back to the drawing
    photos.set(id, hit)
    return hit
  }, [id]).data ?? null
}

export const PAINTS = [['#f2f3f1', 'أبيض', 'White'], ['#17191b', 'أسود', 'Black'], ['#8d9396', 'رمادي', 'Grey'], ['#c9ced0', 'فضي', 'Silver'], ['#a3202a', 'أحمر', 'Red'], ['#1f3f78', 'أزرق', 'Blue'], ['#d6c7a8', 'بيج', 'Beige']] as const
/** Every film of a request on one car. */
export function lookOf(cat: Catalog, inputs: CarInput[]): CarLook {
  const [first] = inputs
  const look: CarLook = { body: cat.classes.find(c => c.id === first?.classId)?.body ?? 'sedan', paint: first?.paint ?? '#d9dcdc', coats: [], tints: [] }
  for (const i of inputs) {
    const film = cat.films.find(f => f.id === i.filmId), color = film?.colors.find(c => c.id === i.colorId)
    if (!film || !color) continue
    const parts = coveredParts(cat, i)
    if (i.service === 'tint') look.tints.push({ vlt: color.vlt ?? 50, parts })
    else look.coats.push({ color: color.hex, finish: film.finish, clear: film.clear, parts, accent: i.accent, pattern: i.service === 'wrap' ? cat.designs.find(d => d.id === i.designId)?.pattern : undefined })
  }
  return look
}
const hasClear = (l: CarLook) => l.coats.some(c => c.clear)

export function LinePicture({ input, slug }: { input: unknown; slug?: string }) {
  const { t } = useApp()
  const { data } = useCatalog(slug)
  const i = input as LineInput
  const photo = usePhoto(i.type === 'car' ? i.photoId : '')
  if (i.type === 'custom') return <span aria-hidden="true" />
  if (photo) return <img className="art shot" src={photo} alt={t('صورة سيارة الزبون مع التصميم', 'The customer’s car with the design')} />
  if (!data) return <span aria-hidden="true" />
  const look = lookOf(data, [i])
  return <CarArt look={look} mark={hasClear(look)} />
}
/** Large picture under a quote line, and the car from both sides with the covered parts marked for the workshop. */
export function LineDrawing({ input, slug, on }: { input: unknown; slug?: string; on: 'customer' | 'quote' | 'factory' }) {
  const { data } = useCatalog(slug)
  const i = input as LineInput
  if (i.type === 'custom' || !data || on === 'quote') return null
  const look = lookOf(data, [i])
  if (on === 'customer') return <div className="linebig"><CarArt scene look={look} mark={hasClear(look)} /></div>
  return <div className="jobart"><CarArt look={look} mark /><CarArt look={look} view="top" mark /></div>
}

export function CarPicker({ cat, value: v, onChange }: { cat: Catalog; value: CarInput; onChange(p: Partial<CarInput>): void }) {
  const { t, tx } = useApp()
  const own = cat.models.find(m => m.id === v.modelId)
  const [q, setQ] = useState<string | null>(null)
  const text = q ?? (own ? `${own.make} ${own.model}` : '')
  const name = (m: CarModel) => `${m.make} ${m.model}`
  const pick = (s: string) => {
    setQ(s)
    const m = cat.models.find(x => name(x).toLowerCase() === s.trim().toLowerCase())
    if (m) { setQ(null); onChange({ modelId: m.id, classId: m.classId }) } else if (v.modelId) onChange({ modelId: '' })
  }
  return <>
    <div className="sizes" role="group" aria-label={t('حجم السيارة', 'Car size')}>{cat.classes.map(c => <button key={c.id} type="button" aria-pressed={c.id === v.classId} onClick={() => { setQ(null); onChange({ classId: c.id, modelId: '' }) }}><CarArt look={{ body: c.body, paint: c.id === v.classId ? v.paint : '#c4cdcf', coats: [], tints: [] }} /><span>{tx(c.name)}</span></button>)}</div>
    <div className="grid2">
      {cat.models.length > 0 && <Field label={t('أو دوّر على سيارتك', 'Or find your car')}>{id => <><input id={id} list={`${id}l`} value={text} placeholder="Toyota Corolla" dir="ltr" onChange={e => pick(e.target.value)} /><datalist id={`${id}l`}>{cat.models.map(m => <option key={m.id} value={name(m)} />)}</datalist></>}</Field>}
      <Field label={t('سنة الصنع (اختياري)', 'Year (optional)')}>{id => <NumberBox id={id} value={v.year} onChange={n => onChange({ year: n !== null && n >= 1950 && n <= 2100 ? Math.round(n) : null })} />}</Field></div>
    <div className="swatches" role="group" aria-label={t('لون السيارة هلأ', 'Car colour today')}><span>{t('لونها هلأ', 'Colour today')}</span>{PAINTS.map(([hex, ar, en]) => <button key={hex} type="button" style={{ background: hex }} title={t(ar, en)} aria-label={t(ar, en)} aria-pressed={v.paint === hex} onClick={() => onChange({ paint: hex })} />)}</div>
  </>
}

/** Film, colour, coverage, design and extras for one service. */
export function FilmFields({ cat, value: v, onChange }: { cat: Catalog; value: CarInput; onChange(v: CarInput): void }) {
  const { t, tx, lang } = useApp()
  const [seek, setSeek] = useState('')
  const up = (p: Partial<CarInput>) => onChange({ ...v, ...p })
  const films = cat.films.filter(f => f.service === v.service && (f.active || f.id === v.filmId))
  const film = films.find(f => f.id === v.filmId)
  const packs = cat.packages.filter(p => p.service === v.service && (p.active || p.id === v.packageId))
  const parts = coveredParts(cat, v)
  const extras = cat.extras.filter(x => x.services.includes(v.service) && (x.active || v.extras.includes(x.id)))
  const designs = cat.designs.filter(d => d.active || d.id === v.designId)
  const pickFilm = (f: Film) => up({ filmId: f.id, colorId: f.colors.find(c => c.id === v.colorId)?.id ?? f.colors[0]?.id ?? '' })
  const toggle = (p: Part) => { const next = parts.includes(p) ? parts.filter(x => x !== p) : [...parts, p]; up({ packageId: '', parts: next }) }
  const list = lang === 'ar' ? '، ' : ', '
  const many = films.reduce((n, f) => n + f.colors.length, 0) > 14
  const hits = seek.trim().toLowerCase()
  return <>
    <div className="field"><span className="lbl">{v.service === 'tint' ? t('الفيلم والدرجة', 'Film and shade') : t('الفيلم واللون', 'Film and colour')}</span>
      {many && <input type="search" id={`seek-${v.service}`} aria-label={t('دوّر على لون', 'Search colours')} placeholder={t('دوّر باسم اللون أو رقمه', 'Search by colour name or code')} value={seek} onChange={e => setSeek(e.target.value)} />}
      <div className="films">{films.map(f => { const colors = f.colors.filter(c => !hits || `${c.name.ar} ${c.name.en} ${c.code}`.toLowerCase().includes(hits)); return colors.length > 0 && <div key={f.id} className={f.id === v.filmId ? 'on' : ''}><button type="button" className="filmname" aria-pressed={f.id === v.filmId} onClick={() => pickFilm(f)}><b>{tx(f.name)}</b><small>{v.service === 'tint' ? tx(f.about) : [tx(FINISH[f.finish]), tx(f.about)].filter(Boolean).join(' · ')}</small></button>
        <div className="swatches" role="group" aria-label={tx(f.name)}>{colors.map(c => <button key={c.id} type="button" className={f.finish} style={{ backgroundColor: c.hex }} title={tx(c.name)} aria-label={`${tx(f.name)} ${tx(c.name)}`} aria-pressed={f.id === v.filmId && c.id === v.colorId} onClick={() => up({ filmId: f.id, colorId: c.id })}>{c.vlt && <i>{c.vlt}</i>}</button>)}</div></div> })}</div>
      {film && <small>{tx(film.name)}{list}{tx(film.colors.find(c => c.id === v.colorId)?.name)}{film.years > 0 && `${list}${t(`كفالة ${film.years} سنين`, `${film.years}-year warranty`)}`}</small>}</div>
    <div className="field"><span className="lbl">{t('شو بدك تغطي؟', 'What should it cover?')}</span>
      <div className="packs">{packs.map(p => <button key={p.id} type="button" aria-pressed={p.id === v.packageId} onClick={() => up({ packageId: p.id, parts: p.parts })}><b>{tx(p.name)}</b><small>{tx(p.about)}</small></button>)}
        <button type="button" aria-pressed={!v.packageId} onClick={() => up({ packageId: '', parts })}><b>{t('قطعة قطعة', 'Part by part')}</b><small>{t('اختار القطع بنفسك', 'Choose the parts yourself')}</small></button></div>
      {!v.packageId && <div className="chips parts">{partsOf(v.service).map(p => <button key={p} type="button" aria-pressed={parts.includes(p)} onClick={() => toggle(p)}>{tx(PART[p])}</button>)}</div>}</div>
    {v.service === 'wrap' && designs.length > 0 && <div className="grid2"><Pick label={t('تصميم فوق اللون', 'Design on top')} value={v.designId} onChange={designId => up({ designId })} items={[{ id: '', label: t('بلا', 'None') }, ...designs.map(d => ({ id: d.id, label: tx(d.name) }))]} />
      {v.designId && <Field label={t('لون التصميم', 'Design colour')}>{id => <input id={id} type="color" value={v.accent} onChange={e => up({ accent: e.target.value })} />}</Field>}</div>}
    <div className="extras">{extras.map(x => <Check key={x.id} label={tx(x.name)} value={v.extras.includes(x.id)} onChange={on => up({ extras: on ? [...v.extras, x.id] : v.extras.filter(e => e !== x.id) })} />)}
      <Check label={v.service === 'tint' ? t('في تظليل قديم لازم ينشال', 'There is an old tint to take off') : t('في فيلم قديم لازم ينشال', 'There is an old film to take off')} value={v.oldFilm} onChange={oldFilm => up({ oldFilm })} /></div>
  </>
}

/** Turns the chosen film into what the photo recolouring needs. */
export function filmOn(cat: Catalog, i?: CarInput) {
  const f = cat.films.find(x => x.id === i?.filmId), c = f?.colors.find(x => x.id === i?.colorId)
  return f && c ? { film: { color: c.hex, finish: f.finish, clear: f.clear }, vlt: c.vlt ?? null } : { film: null, vlt: null }
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, tx, has } = useApp()
  const api = useApi<WrapMethods>()
  const { toast, say } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [last, setLast] = useState<CarInput | null>(v.type === 'car' ? v : null)
  const [photo, setPhoto] = useState(false)
  const studio = useRef<PhotoHandle>(null)
  return <Loaded from={cat}>{c => {
    const services = (['wrap', 'ppf', 'tint'] as Service[]).filter(s => c.films.some(f => f.active && f.service === s) || (v.type === 'car' && v.service === s))
    const on = v.type === 'car' ? filmOn(c, v) : null
    return <>
      <div className="chips kinds">{services.map(s => <button key={s} type="button" aria-pressed={v.type === 'car' && v.service === s} onClick={() => { if (v.type !== 'car' || v.service !== s) onChange(defaultInput(c, s, v.type === 'car' ? v : last ?? {})) }}>{tx(SERVICE[s])}</button>)}
        <button type="button" aria-pressed={v.type === 'custom'} onClick={() => { if (v.type === 'car') { setLast(v); onChange({ type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 }) } }}>{t('بند حر', 'Free line')}</button></div>
      {v.type === 'car' ? <><CarPicker cat={c} value={v} onChange={p => onChange({ ...v, ...p })} /><FilmFields cat={c} value={v} onChange={onChange} />
        {advise(c, v).map((a, n) => <p key={n} className="advice">{tx(a)}</p>)}
        <div className="row"><Button small onClick={() => setPhoto(!photo)} aria-expanded={photo}>{t('صورة سيارة الزبون', 'Photo of the customer’s car')}</Button>{v.photoId && <Button small kind="danger" onClick={() => onChange({ ...v, photoId: '' })}>{t('شيل الصورة من البند', 'Remove the photo from this line')}</Button>}</div>
        {photo && <><PhotoStudio ref={studio} area={v.service === 'tint' ? 'glass' : 'body'} film={v.service === 'tint' ? null : on!.film} vlt={v.service === 'tint' ? on!.vlt : null} sample={{ body: c.classes.find(k => k.id === v.classId)?.body ?? 'sedan', paint: v.paint, coats: [], tints: [] }} />
          <Button small onClick={async () => { const image = studio.current?.picture(); if (!image) return toast(t('اختار صورة أول', 'Choose a photo first'), true); try { onChange({ ...v, photoId: (await api('photos.save', { image })).id }); setPhoto(false) } catch (e) { toast(say(e), true) } }}>{t('حط الصورة على البند', 'Put this picture on the line')}</Button></>}</>
        : <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
    </>
  }}</Loaded>
}
/** A new line starts with the same car as the one before it, on a service the quote does not have yet. */
export async function newInput(call: RawCall, from?: { lines: { input: unknown }[] }): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog
  const cars = (from?.lines ?? []).map(l => l.input as LineInput).filter(i => i.type === 'car')
  const offered = (['wrap', 'ppf', 'tint'] as Service[]).filter(s => cat.films.some(f => f.active && f.service === s))
  const service = offered.find(s => !cars.some(c => c.service === s)) ?? offered[0]
  return service && cat.classes.length ? defaultInput(cat, service, cars.at(-1)) : { type: 'custom', title: '–', price: 0, cost: 0 }
}

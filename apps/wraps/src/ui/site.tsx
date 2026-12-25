import { addDays, dayOf, type Out } from '@sys/core'
import { Area, Button, CopyLink, Loaded, Pick, TextField, go, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { WrapMethods } from '../system'
import type { Catalog, Part, Service } from '../system/catalog'
import { PART, SERVICE, coveredParts, defaultInput } from '../system/engine'
import type { CarInput } from '../system/input'
import { CarArt } from './art'
import { CarPicker, FilmFields, filmOn, lookOf, useCatalog, usePhoto } from './line'
import { PhotoStudio, type PhotoHandle } from './photostudio'

type Shop = Out<WrapMethods['site.company']>
type Front = Out<WrapMethods['site.studio']>
type Estimate = Out<WrapMethods['site.estimate']>
const SERVICES: Service[] = ['wrap', 'ppf', 'tint']

/** Black or white, whichever reads better on the shop's own colour. */
export const inkOn = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#101819' : '#ffffff' }
const paintOf = (f: Front) => (f.color ? { '--brand': f.color, '--on-brand': inkOn(f.color) } as CSSProperties : undefined)

export function Site({ slug }: { slug: string }) {
  const api = useApi<WrapMethods>()
  const [, , mode, id] = useRoute()
  const shop = useLoad(() => Promise.all([api('site.company', { slug }), api('site.studio', { slug })]), [slug])
  const cat = useCatalog(slug)
  return <Loaded from={shop}>{([s, f]) => <div className={`public ${mode === 'embed' ? 'embed' : ''}`} style={paintOf(f)}><Loaded from={cat}>{c => mode === 'look' && id ? <Look slug={slug} shop={s} front={f} cat={c} id={id} /> : <Studio slug={slug} shop={s} front={f} cat={c} bare={mode === 'embed'} />}</Loaded></div>}</Loaded>
}

function Frame({ slug, shop, front, bare, children }: { slug: string; shop: Shop; front: Front; bare?: boolean; children: ReactNode }) {
  const { tx, lang, setLang } = useApp()
  const other = <button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button>
  return <>{!bare && <header className="shopbar"><a href={`#site-${slug}`}>{front.logo ? <img src={front.logo} alt={tx(shop.name)} /> : <b>{tx(shop.name)}</b>}</a>{other}</header>}
    <main>{children}</main>
    <footer className="shopfoot">{bare ? other : <><div><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></div>{front.branches.map(b => <div key={b.id}><b>{tx(b.name)}</b><span>{tx(b.address)}</span><span dir="ltr">{b.phone}</span></div>)}</>}</footer></>
}

function Studio({ slug, shop, front, cat, bare }: { slug: string; shop: Shop; front: Front; cat: Catalog; bare?: boolean }) {
  const { t, tx, money, toast } = useApp()
  const api = useApi<WrapMethods>()
  const { busy, act } = useAction()
  const offered = SERVICES.filter(s => cat.films.some(f => f.active && f.service === s))
  const [tab, setTab] = useState<Service>(offered[0] ?? 'wrap')
  const [all, setAll] = useState<Record<Service, CarInput>>(() => ({ wrap: defaultInput(cat, 'wrap'), ppf: defaultInput(cat, 'ppf'), tint: defaultInput(cat, 'tint') }))
  const [on, setOn] = useState<Service[]>(offered.slice(0, 1))
  const [quotes, setQuotes] = useState<Partial<Record<Service, Estimate>>>({})
  const [view, setView] = useState<'side' | 'top' | 'photo'>('side')
  const [hasPhoto, setHasPhoto] = useState(false)
  const [ai, setAi] = useState<string | null>(null)
  const [saved, setSaved] = useState<{ all: typeof all; on: Service[] }[]>([])
  const photo = useRef<PhotoHandle>(null), ask = useRef<HTMLElement>(null), counted = useRef(false)
  const input = all[tab]
  const chosen = offered.filter(s => on.includes(s))
  // The open tab shows on the car even before it is added.
  const shown = offered.filter(s => on.includes(s) || s === tab).map(s => all[s])
  useEffect(() => { void api('site.track', { slug, what: 'views' }).catch(() => {}) }, []) // eslint-disable-line
  useEffect(() => {
    let live = true
    setAi(null)
    void Promise.all(offered.map(async s => [s, await api('site.estimate', { slug, input: all[s] })] as const)).then(r => { if (live) setQuotes(Object.fromEntries(r)) }, () => { if (live) setQuotes({}) })
    return () => { live = false }
  }, [all]) // eslint-disable-line
  const tried = () => { if (!counted.current) { counted.current = true; void api('site.track', { slug, what: 'previews' }).catch(() => {}) } }
  const change = (v: CarInput) => { setAll({ ...all, [tab]: v }); if (!on.includes(tab)) setOn([...on, tab]); tried() }
  const car = (p: Partial<CarInput>) => { setAll(Object.fromEntries(SERVICES.map(s => [s, { ...all[s], ...p }])) as typeof all); tried() }
  const cur = shop.currency
  const now = quotes[tab]
  const problems = chosen.flatMap(s => quotes[s]?.problems ?? [])
  const total = chosen.reduce((n, s) => n + (quotes[s]?.price ?? 0), 0)
  const priced = shop.publicPrices && chosen.every(s => quotes[s])
  const look = lookOf(cat, shown)
  const parts = coveredParts(cat, input)
  const pick = (p: Part) => { if ((tab === 'tint') !== p.startsWith('glass') && !(tab === 'tint' && p === 'windshield')) return toast(tab === 'tint' ? t('هون التظليل للزجاج بس', 'Tint goes on glass only') : t('الزجاج إله قسم التظليل', 'Glass belongs to window tint')); change({ ...input, packageId: '', parts: parts.includes(p) ? parts.filter(x => x !== p) : [...parts, p] }) }
  const coat = [all.ppf, all.wrap].find(i => shown.includes(i) && filmOn(cat, i).film && !filmOn(cat, i).film!.clear) ?? [all.ppf, all.wrap].find(i => shown.includes(i))
  const makeAi = () => act(async () => { const p = photo.current?.original(); if (p) setAi((await api('site.render', { slug, photo: p, input })).image) })
  if (!offered.length) return <Frame slug={slug} shop={shop} front={front} bare={bare}><section className="band"><h1>{tx(front.title)}</h1><p>{t('الأفلام والأسعار عم تتجهز. احكي معنا هلأ على الهاتف.', 'Our films and prices are on the way. Call us in the meantime.')}</p></section></Frame>
  return <Frame slug={slug} shop={shop} front={front} bare={bare}>
    <section className="studio"><div className="stage">
      <div className="stagebar chips" role="group" aria-label={t('المنظر', 'View')}>{([['side', t('من الجنب', 'Side')], ['top', t('من فوق', 'Top')], ['photo', t('صورة سيارتي', 'My photo')]] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{l}</button>)}</div>
      {view !== 'photo' && <CarArt scene view={view} look={look} mark={tab === 'ppf' && !!filmOn(cat, all.ppf).film?.clear} onPick={pick} picked={parts} label={p => tx(PART[p])} />}
      <div hidden={view !== 'photo'}>{ai ? <figure className="aipic"><img src={ai} alt={t('صورة ذكاء اصطناعي لسيارتك', 'AI picture of your car')} /><figcaption>{t('صورة ذكاء اصطناعي تقريبية.', 'An approximate AI picture.')} <button type="button" onClick={() => setAi(null)}>{t('رجوع للصورة', 'Back to the photo')}</button></figcaption></figure> : null}
        <div hidden={!!ai}><PhotoStudio ref={photo} area={tab === 'tint' ? 'glass' : 'body'} film={filmOn(cat, coat).film} vlt={shown.includes(all.tint) ? filmOn(cat, all.tint).vlt : null} sample={{ ...look, coats: [], tints: [] }} onReady={setHasPhoto} onShown={tried} />
          {front.ai && hasPhoto && <Button disabled={busy} onClick={makeAi}>{busy ? t('عم نجهّز الصورة…', 'Making the picture…') : t('اعمل صورة ذكاء اصطناعي', 'Make an AI picture')}</Button>}</div></div>
      <div className="shelf">{saved.map((s, n) => <button key={n} type="button" onClick={() => { setAll(s.all); setOn(s.on) }} aria-label={`${t('تصميم محفوظ', 'Saved design')} ${n + 1}`}><CarArt look={lookOf(cat, offered.filter(x => s.on.includes(x)).map(x => s.all[x]))} /></button>)}
        <button type="button" className="keep" disabled={!chosen.length} onClick={() => setSaved([...saved, { all, on }].slice(-5))}>{t('احفظ للمقارنة', 'Keep to compare')}</button></div>
    </div>
      <div className="maker"><h1>{tx(front.title)}</h1><p>{tx(shop.intro)}</p>
        <CarPicker cat={cat} value={input} onChange={car} />
        <div className="tabs3" role="group" aria-label={t('الخدمة', 'Service')}>{offered.map(s => <button key={s} type="button" aria-pressed={s === tab} onClick={() => setTab(s)}><b>{tx(SERVICE[s])}</b><small>{on.includes(s) ? t('بطلبك', 'In your request') : t('ضيفها', 'Add it')}</small></button>)}</div>
        <FilmFields key={tab} cat={cat} value={input} onChange={change} />
        {now?.advice.map((a, n) => <p key={n} className="advice">{tx(a)}</p>)}
        <Button small kind="quiet" onClick={() => setOn(on.includes(tab) ? on.filter(s => s !== tab) : [...on, tab])}>{on.includes(tab) ? `${t('شيل من طلبي:', 'Take out of my request:')} ${tx(SERVICE[tab])}` : `${t('ضيف لطلبي:', 'Add to my request:')} ${tx(SERVICE[tab])}`}</Button>
      </div></section>
    <div className="pricebar"><div className="bits">{chosen.map(s => <span key={s}>{tx(SERVICE[s])}{shop.publicPrices && quotes[s]?.price != null && !quotes[s]!.problems.length && <b>{money(quotes[s]!.price!, cur)}</b>}</span>)}{!chosen.length && <span>{t('ضيف خدمة لطلبك', 'Add a service to your request')}</span>}</div>
      <div>{problems.length ? problems.slice(0, 2).map((p, n) => <p key={n} className="problem">{tx(p)}</p>) : <strong>{!shop.publicPrices ? t('السعر بعد الفحص', 'Priced after a check') : priced ? money(total, cur) : '…'}</strong>}<small>{t('سعر تقديري قبل الضريبة وفحص الدهان.', 'An estimate before tax and a paint check.')}</small></div>
      <Button kind="main" disabled={!chosen.length || problems.length > 0} onClick={() => ask.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{t('احفظ التصميم واحجز', 'Save design and book')}</Button></div>
    <section className="band" ref={ask}><Ask slug={slug} shop={shop} front={front} cars={problems.length ? [] : chosen.map(s => all[s])} art={<CarArt scene look={lookOf(cat, chosen.map(s => all[s]))} />} picture={() => (view === 'photo' || hasPhoto ? ai ?? photo.current?.picture() ?? null : null)} ai={!!ai} withPhoto={hasPhoto} /></section>
    <section className="band tinted"><h2>{t('كيف بيمشي الشغل', 'How it works')}</h2><ol className="how">{[[t('صمّم', 'Design'), t('اختار الفيلم وشوف السعر على حجم سيارتك.', 'Pick a film and see the price for your size of car.')], [t('افحص', 'Check'), t('منشوف الدهان والقياس بالورشة ومنأكد السعر.', 'We look at the paint in the shop and confirm the price.')], [t('وافق', 'Approve'), t('بيوصلك عرض على رابط، بتوقّعه من تلفونك.', 'You get a quote by link and sign it on your phone.')], [t('استلم', 'Collect'), t('بتتابع الشغل خطوة خطوة لحد ما تجهز السيارة.', 'Follow each step until the car is ready.')]].map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ol></section>
  </Frame>
}

function Ask({ slug, shop, front, cars, art, picture, ai, withPhoto }: { slug: string; shop: Shop; front: Front; cars: CarInput[]; art: ReactNode; picture(): string | null; ai: boolean; withPhoto: boolean }) {
  const { t, tx, lang, date: show, installed } = useApp()
  const api = useApi<WrapMethods>()
  const { busy, act } = useAction()
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i + 1)).filter(d => !shop.daysOff.includes(d.getDay())).slice(0, 8)
  const [day, setDay] = useState(dayOf(days[0]))
  const [time, setTime] = useState('')
  const slots = useLoad(() => api('site.slots', { slug, date: day }), [slug, day])
  const [f, set] = useState({ name: '', phone: '', email: '', note: '', branchId: front.branches[0]?.id ?? '' })
  const [done, setDone] = useState<{ look: string | null; visit: string | null; image: string | null } | null>(null)
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { weekday: 'short', day: 'numeric', month: 'short' })
  if (done) return <div className="asking" role="status"><div className="askart">{done.image ? <img src={done.image} alt={t('تصميمك', 'Your design')} /> : art}</div><div className="thanks"><h2>{t('وصلنا تصميمك', 'We have your design')}</h2>
    <p>{done.visit ? `${t('منشوفك', 'See you on')} ${show(done.visit.slice(0, 10))} ${t('الساعة', 'at')} ${done.visit.slice(11)}. ` : ''}{t('رح نتواصل معك للتأكيد.', 'We will contact you to confirm.')}</p>
    <div className="row">{done.look && <Button kind="main" onClick={() => go(`site-${slug}-look-${done.look}`)}>{t('افتح صفحة تصميمك', 'Open your design page')}</Button>}{done.look && installed && <CopyLink hash={`site-${slug}-look-${done.look}`} label={t('انسخ الرابط وشاركه', 'Copy the link to share')} />}{done.image && installed && <a className="btn plain" download="my-car.jpg" href={done.image}>{t('نزّل الصورة', 'Download the picture')}</a>}<Button onClick={() => setDone(null)}>{t('طلب جديد', 'New request')}</Button></div></div></div>
  return <form className="asking" onSubmit={e => { e.preventDefault(); void act(async () => {
    const visit = time ? `${day}T${time}` : null, image = cars.length ? picture() : null
    const r = await api('site.request', { slug, ...f, visit, cars, image, ai: ai && !!image }).catch(err => { setTime(''); void slots.reload(); throw err })
    setDone({ look: r.look, visit, image }); requestAnimationFrame(() => document.querySelector('.asking')?.scrollIntoView({ block: 'center' })); set({ ...f, name: '', phone: '', email: '', note: '' }); setTime(''); void slots.reload()
  }) }}><div className="askart">{art}<p>{withPhoto && cars.length > 0 ? t('صورة سيارتك مع التصميم بتوصل للورشة مع الطلب، وبتنشال إذا طلبت.', 'Your car’s picture goes to the shop with this request, and is deleted if you ask.') : t('منحفظ تصميمك على رابط بتقدر تشاركه.', 'We save your design at a link you can share.')}</p></div>
    <div><h2>{t('احفظ تصميمك واحجز فحص', 'Save your design and book a check')}</h2>
      <div className="grid2"><TextField label={t('الاسم', 'Name')} autoComplete="name" value={f.name} onChange={name => set({ ...f, name })} required maxLength={100} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" autoComplete="tel" pattern="[+0-9][0-9 \(\)\-]{5,24}" value={f.phone} onChange={phone => set({ ...f, phone })} required /><TextField label={t('الإيميل (اختياري)', 'Email (optional)')} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={email => set({ ...f, email })} />
        {front.branches.length > 1 && <Pick label={t('الفرع', 'Branch')} value={f.branchId} onChange={branchId => set({ ...f, branchId })} items={front.branches.map(b => ({ id: b.id, label: tx(b.name) }))} />}</div>
      <span className="lbl">{t('موعد الفحص (اختياري)', 'Time for the check (optional)')}</span>
      <div className="chips" role="group" aria-label={t('اليوم', 'Day')}>{days.map(d => <button key={dayOf(d)} type="button" aria-pressed={day === dayOf(d)} onClick={() => { setDay(dayOf(d)); setTime('') }}>{fmt.format(d)}</button>)}</div>
      <Loaded from={slots}>{free => free.length ? <div className="chips" role="group" aria-label={t('الساعة', 'Time')}>{free.map(s => <button key={s} type="button" dir="ltr" aria-pressed={time === s} onClick={() => setTime(time === s ? '' : s)}>{s}</button>)}</div> : <p>{t('هاليوم مليان، جرّب يوم تاني.', 'This day is full. Try another.')}</p>}</Loaded>
      <Area label={t('ملاحظات', 'Notes')} rows={2} value={f.note} onChange={note => set({ ...f, note })} />
      <Button type="submit" kind="main" disabled={busy || (!time && !cars.length)}>{time ? t('احفظ واحجز الموعد', 'Save and book') : t('احفظ وابعت الطلب', 'Save and send')}</Button></div></form>
}

/** The page behind a shared design link. */
function Look({ slug, shop, front, cat, id }: { slug: string; shop: Shop; front: Front; cat: Catalog; id: string }) {
  const { t, tx, money, date } = useApp()
  const api = useApi<WrapMethods>()
  const data = useLoad(() => api('site.look', { slug, id }), [slug, id])
  const photo = usePhoto(data.data?.photoId ?? '')
  return <Frame slug={slug} shop={shop} front={front}><Loaded from={data}>{d => {
    const look = lookOf(cat, d.cars.map(c => c.input))
    const total = d.cars.every(c => c.price !== null) ? d.cars.reduce((n, c) => n + c.price!, 0) : null
    return <section className="looks"><div className="lookart">{photo ? <figure><img src={photo} alt={t('السيارة مع التصميم', 'The car with the design')} /><figcaption>{d.ai ? t('صورة ذكاء اصطناعي تقريبية.', 'An approximate AI picture.') : t('تلوين تقريبي للصورة، مو صورة ذكاء اصطناعي.', 'An approximate recolour of the picture, not an AI picture.')}</figcaption></figure> : <CarArt scene look={look} />}{!photo && <CarArt scene view="top" look={look} />}</div>
      <div className="lookinfo"><h1>{t('تصميم سيارتك', 'Your car design')}</h1><p>{date(d.createdAt)}</p>
        {d.cars.map((c, n) => <article key={n}><h2>{tx(c.title)}</h2><p>{c.specs.map((s, i) => <span key={i}>{i > 0 && ' · '}<bdi>{tx(s.value)}</bdi></span>)}</p>{c.price !== null && <strong>{money(c.price, shop.currency)}</strong>}</article>)}
        {total !== null && d.cars.length > 1 && <p className="sum">{t('المجموع التقديري', 'Estimated total')} <strong>{money(total, shop.currency)}</strong></p>}
        <Button kind="main" onClick={() => go(`site-${slug}`)}>{t('صمّم سيارتك', 'Design your own')}</Button></div></section>
  }}</Loaded></Frame>
}

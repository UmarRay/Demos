import { addDays, dayOf, type Out, type Text } from '@sys/core'
import { Area, Button, Empty, Loaded, Modal, NumField, Pick, TextField, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { WeddingMethods } from '../system'
import type { Section } from '../system/catalog'
import { SIZE_NAMES, packagePieces } from '../system/engine'
import type { DesignInput } from '../system/input'
import type { PublicCatalog } from '../system/methods'
import { Scene } from './art'
import { SECTIONS } from './catalog'
import { ItemArt, usePublicCatalog } from './line'
import { ImagesEditor, KIND, daysAr, Palette, PaletteEditor } from './panels'

const T = (ar: string, en: string): Text => ({ ar, en })
const PALETTES: { name: Text; colors: string[] }[] = [
  { name: T('غروب ناعم', 'Soft sunset'), colors: ['#f7c5b5', '#fff4ea', '#f08a6c', '#e9b44c'] },
  { name: T('أبيض وأخضر', 'White and green'), colors: ['#fffdf6', '#f3f0dd', '#dfe8cf', '#fffaf0'] },
  { name: T('خمري وورد', 'Burgundy and rose'), colors: ['#8a2440', '#d9798c', '#f3cfd1', '#5d1a2e'] },
  { name: T('لافندر', 'Lavender'), colors: ['#b9a3d8', '#e6dcf2', '#fbf6ff', '#8a78b8'] },
  { name: T('دوّار الشمس', 'Sunflower'), colors: ['#f5b92e', '#fff3cc', '#e8782f', '#fbe08a'] },
]
type Shop = Out<WeddingMethods['site.catalog']> & { slug: string; name: Text; intro: Text; address: Text; phone: string; email: string; currency: string; publicPrices: boolean; daysOff: number[] }
interface Chosen { kind: 'design' | 'rental'; id: string; size: DesignInput['size']; qty: number }
/** The server sets recipe and adjust itself; they are here only because the method's type names them. */
const toItem = (c: Chosen) => ({ qty: c.qty, input: c.kind === 'design' ? { type: 'design' as const, designId: c.id, size: c.size, recipe: null, adjust: 0 } : { type: 'rental' as const, rentalId: c.id, adjust: 0 } })
const PHONE = '[+0-9][0-9 \\(\\)\\-]{5,24}'

export function Site({ slug }: { slug: string }) {
  const api = useApi<WeddingMethods>()
  const company = useLoad(() => api('site.company', { slug }), [slug])
  const cat = usePublicCatalog(slug)
  return <div className="public wed"><Loaded from={company}>{c => <Loaded from={cat}>{k => <Front shop={{ ...k, ...c }} />}</Loaded>}</Loaded></div>
}

function Front({ shop }: { shop: Shop }) {
  const { t, tx, lang, setLang, date } = useApp()
  const api = useApi<WeddingMethods>()
  const [palette, setPalette] = useState(PALETTES[0].colors)
  const [day, setDay] = useState('')
  const free = useLoad(async () => (day ? (await api('site.date', { slug: shop.slug, date: day })).state : null), [day])
  const [guests, setGuests] = useState(120)
  const [list, setList] = useState<Chosen[]>([])
  const plan = useRef<HTMLElement>(null), store = useRef<HTMLElement>(null), ask = useRef<HTMLElement>(null)
  const to = (r: RefObject<HTMLElement | null>) => r.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const ready = shop.designs.filter(d => d.shop)
  return <>
    <header className="shopbar"><a href={`#site-${shop.slug}`}><b>{tx(shop.name)}</b></a><nav className="row"><button type="button" onClick={() => to(plan)}>{t('صمّم حفلك', 'Plan your event')}</button>{shop.publicPrices && ready.length > 0 && <button type="button" onClick={() => to(store)}>{t('المتجر', 'Shop')}</button>}<button type="button" onClick={() => to(ask)}>{t('احكي معنا', 'Contact us')}</button><button type="button" className="lang" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></nav></header>
    <main>
      <section className="hero"><Scene palette={palette} /><div className="heroside"><div className="herotext"><h1>{t('شوف ألوان عرسك قبل ما يصير', 'See your wedding colours before the day')}</h1><p>{tx(shop.intro)}</p></div>
        <div className="heroform"><div role="group" aria-label={t('لوّن القوس', 'Colour the arch')}><b>{t('لوّن القوس', 'Colour the arch')}</b><div className="palettes">{PALETTES.map(p => <button key={p.name.en} type="button" title={tx(p.name)} aria-label={tx(p.name)} aria-pressed={p.colors.join() === palette.join()} onClick={() => setPalette(p.colors)}><Palette colors={p.colors} /></button>)}</div></div>
          <div><label htmlFor="when"><b>{t('يومك فاضي عنا؟', 'Is your day free?')}</b></label><input id="when" type="date" min={dayOf(new Date())} value={day} onChange={e => setDay(e.target.value)} />
            <p role="status">{!day ? t('اختار التاريخ ومنقلك فوراً.', 'Pick a date and we will tell you right away.') : free.data === 'free' ? t(`${date(day)} فاضي. احجزه باستشارة مجانية.`, `${date(day)} is free. Hold it with a free consultation.`) : free.data === 'full' ? t('هاليوم محجوز عنا. جرّب يوم قريب منه.', 'That day is taken. Try one near it.') : free.data === 'past' ? t('هالتاريخ مضى.', 'That date has passed.') : '…'}</p></div>
          <Button kind="main" onClick={() => to(plan)}>{t('صمّم حفلك', 'Plan your event')}</Button></div></div></section>
      <Planner shop={shop} list={list} setList={setList} guests={guests} setGuests={setGuests} refTo={plan} onNext={() => to(ask)} />
      {shop.publicPrices && ready.length > 0 && <Store shop={shop} refTo={store} />}
      <Inquiry shop={shop} list={list} onDone={() => setList([])} guests={guests} setGuests={setGuests} day={day} setDay={setDay} palette={palette} setPalette={setPalette} refTo={ask} />
    </main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer></>
}

const Stepper = ({ name, value, onChange }: { name: string; value: number; onChange(n: number): void }) => { const { t } = useApp(); return <div className="qty"><button type="button" aria-label={`${t('أقل', 'Fewer')}: ${name}`} onClick={() => onChange(value - 1)}>−</button><span aria-live="polite">{value}</span><button type="button" aria-label={`${t('أكتر', 'More')}: ${name}`} disabled={value >= 999} onClick={() => onChange(value + 1)}>+</button></div> }

/** A package shows its big pieces first; the bouquets look alike in all of them. */
const faces = (shop: Shop, items: PublicCatalog['packages'][number]['items']) => {
  const rank = (x: (typeof items)[number]) => { const s = shop.designs.find(d => d.id === x.itemId)?.section; return s === 'reception' ? 0 : s === 'ceremony' ? 1 : s ? 3 : 2 }
  return [...items].sort((a, b) => rank(a) - rank(b)).slice(0, 3)
}
type Tab = Section | 'rental'
function Planner({ shop, list, setList, guests, setGuests, refTo, onNext }: { shop: Shop; list: Chosen[]; setList(l: Chosen[]): void; guests: number; setGuests(n: number): void; refTo: RefObject<HTMLElement | null>; onNext(): void }) {
  const { t, tx, money } = useApp()
  const api = useApi<WeddingMethods>()
  const [tab, setTab] = useState<Tab>('ceremony')
  const [sum, setSum] = useState<{ prices: number[] | null; total: number | null } | null>(null)
  const tables = Math.ceil(guests / shop.seats)
  useEffect(() => {
    if (!list.length) return setSum(null)
    let live = true
    api('site.estimate', { slug: shop.slug, items: list.map(toItem) }).then(r => { if (live) setSum(r) }, () => { if (live) setSum(null) })
    return () => { live = false }
  }, [list]) // eslint-disable-line
  const put = (c: Chosen) => { setPack(''); setList(c.qty < 1 ? list.filter(x => x.id !== c.id) : list.some(x => x.id === c.id) ? list.map(x => (x.id === c.id ? c : x)) : [...list, c]) }
  const items = tab === 'rental' ? shop.rentals.filter(r => r.isPublic) : shop.designs.filter(d => d.isPublic && d.section === tab)
  const known = (c: { kind: Chosen['kind']; id: string }) => (c.kind === 'design' ? shop.designs : shop.rentals).find(x => x.id === c.id)
  // Until a piece is changed by hand, the package keeps following the number of guests.
  const [pack, setPack] = useState('')
  const fromPack = (id: string, n: number) => { const p = shop.packages.find(x => x.id === id); if (!p) return; setPack(id); setList(packagePieces(p, n, shop).map(x => ({ kind: x.kind, id: x.itemId, size: 'regular', qty: x.qty }))) }
  return <section className="band" ref={refTo}><div className="bandhead"><h2>{t('صمّم حفلك', 'Plan your event')}</h2><p>{shop.publicPrices ? t('اختار باكيج أو قطعة قطعة، والسعر بيتحدّث معك.', 'Start from a package or piece by piece. The price follows along.') : t('اختار اللي بيعجبك ومنبعتلك عرض سعر.', 'Choose what you like and we will send you a quote.')}</p></div>
    <div className="planner"><div>
      <div className="guests"><label htmlFor="guests"><b>{t('عدد الضيوف', 'Guests')}</b></label><input id="guests" type="range" min={20} max={500} step={10} value={guests} onChange={e => { const n = Number(e.target.value); setGuests(n); if (pack && list.length) fromPack(pack, n) }} /><strong>{guests}</strong><small>{t(`${tables} طاولة`, `${tables} tables`)}</small></div>
      {shop.packages.length > 0 && <div className="packs">{shop.packages.map(p => <button key={p.id} type="button" aria-pressed={pack === p.id && list.length > 0} onClick={() => fromPack(p.id, guests)}><span className="trio">{faces(shop, p.items).map(x => <ItemArt key={x.itemId} cat={shop} kind={x.kind} id={x.itemId} />)}</span><b>{tx(p.name)}</b><span>{tx(p.about)}</span></button>)}</div>}
      <div className="chips" role="group" aria-label={t('الأقسام', 'Sections')}>{(['ceremony', 'reception', 'personal', 'rental'] as Tab[]).map(k => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{k === 'rental' ? t('تأجير', 'Rentals') : tx(SECTIONS[k])}</button>)}</div>
      <div className="pieceslist">{items.map(x => { const kind = tab === 'rental' ? 'rental' as const : 'design' as const, c = list.find(y => y.id === x.id); return <article key={x.id} className={c ? 'on' : ''}><ItemArt cat={shop} kind={kind} id={x.id} /><div><h3>{tx(x.name)}</h3><p>{tx(x.about)}</p>
        <div className="row between">{x.price !== null ? <strong>{money(x.price, shop.currency)}</strong> : <span />}{c ? <Stepper name={tx(x.name)} value={c.qty} onChange={qty => put({ ...c, qty })} /> : <Button small aria-label={`${t('ضيف', 'Add')} ${tx(x.name)}`} onClick={() => put({ kind, id: x.id, size: 'regular', qty: 'section' in x && (x.look === 'low' || x.look === 'tall') ? Math.max(1, tables) : 1 })}>{t('ضيف', 'Add')}</Button>}</div></div></article> })}</div></div>
      <aside className="basket"><h3>{t('حفلك', 'Your event')}</h3>
        {list.length ? <><ul>{list.map((c, i) => <li key={c.id}><ItemArt cat={shop} kind={c.kind} id={c.id} /><div><b>{tx(known(c)?.name)}</b>{c.kind === 'design' && <select aria-label={`${t('الحجم', 'Size')}: ${tx(known(c)?.name)}`} value={c.size} onChange={e => put({ ...c, size: e.target.value as Chosen['size'] })}>{(Object.keys(SIZE_NAMES) as Chosen['size'][]).map(s => <option key={s} value={s}>{tx(SIZE_NAMES[s])}</option>)}</select>}</div><div className="end"><Stepper name={tx(known(c)?.name)} value={c.qty} onChange={qty => put({ ...c, qty })} />{sum?.prices?.[i] !== undefined && <span>{money(sum.prices[i], shop.currency)}</span>}</div></li>)}</ul>
          {sum?.total != null && <p className="sum"><span>{t('السعر التقديري', 'Estimate')}</span><strong>{money(sum.total, shop.currency)}</strong></p>}<p className="fine">{t('التوصيل والتركيب بينحسبوا حسب المكان. السعر النهائي بعد الاستشارة.', 'Delivery and set-up depend on the venue. The final price follows the consultation.')}</p><Button kind="main" className="full" onClick={onNext}>{t('كمّل وابعت الطلب', 'Continue to your request')}</Button><Button kind="quiet" small onClick={() => setList([])}>{t('فضّي القائمة', 'Clear the list')}</Button></>
          : <p className="fine">{t('القائمة فاضية. اختار باكيج أو ضيف قطعة.', 'Nothing here yet. Choose a package or add a piece.')}</p>}</aside></div></section>
}

function Store({ shop, refTo }: { shop: Shop; refTo: RefObject<HTMLElement | null> }) {
  const { t, tx, money } = useApp()
  const api = useApi<WeddingMethods>()
  const { busy, act } = useAction()
  const [cart, setCart] = useState<Record<string, number>>({})
  const [open, setOpen] = useState(false)
  const first = dayOf(addDays(new Date(), shop.shopDays))
  const [f, set] = useState({ name: '', phone: '', email: '', address: '', note: '', date: first })
  const ready = shop.designs.filter(d => d.shop), chosen = ready.filter(d => cart[d.id])
  const total = chosen.reduce((n, d) => n + (d.price ?? 0) * cart[d.id], 0)
  const items = chosen.map(d => toItem({ kind: 'design', id: d.id, size: 'regular', qty: cart[d.id] }))
  const send = () => act(async () => { const { token } = await api('site.shop', { slug: shop.slug, ...f, items }); go(`q-${token}`) })
  return <section className="band blush" ref={refTo}><div className="bandhead"><h2>{t('ورد جاهز للتوصيل', 'Flowers ready to deliver')}</h2><p>{t(`اطلبه هلأ وبيوصل بعد ${daysAr(shop.shopDays)} أو أكتر.`, `Order now, delivered from ${shop.shopDays} days ahead.`)}</p></div>
    <div className="store">{ready.map(d => <article key={d.id}><ItemArt cat={shop} kind="design" id={d.id} /><h3>{tx(d.name)}</h3><p>{tx(d.about)}</p><div className="row between"><strong>{money(d.price ?? 0, shop.currency)}</strong>{cart[d.id] ? <Stepper name={tx(d.name)} value={cart[d.id]} onChange={n => setCart({ ...cart, [d.id]: n })} /> : <Button small aria-label={`${t('للسلة', 'Add to basket')}: ${tx(d.name)}`} onClick={() => setCart({ ...cart, [d.id]: 1 })}>{t('للسلة', 'Add to basket')}</Button>}</div></article>)}</div>
    {total > 0 && <div className="cartbar"><span>{t('سلتك', 'Your basket')} <strong>{money(total, shop.currency)}</strong></span><Button kind="main" onClick={() => setOpen(true)}>{t('اطلب', 'Order')}</Button></div>}
    {open && <Modal title={t('طلب توصيل', 'Delivery order')} onClose={() => setOpen(false)}><form onSubmit={e => { e.preventDefault(); void send() }}><ul className="feed">{chosen.map(d => <li key={d.id}><div>{tx(d.name)} × {cart[d.id]}</div><b>{money((d.price ?? 0) * cart[d.id], shop.currency)}</b></li>)}</ul>
      <div className="grid2"><TextField label={t('يوم التوصيل', 'Delivery day')} type="date" min={first} required value={f.date} onChange={date => set({ ...f, date })} /><TextField label={t('الاسم', 'Name')} autoComplete="name" required maxLength={100} value={f.name} onChange={name => set({ ...f, name })} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" autoComplete="tel" pattern={PHONE} required value={f.phone} onChange={phone => set({ ...f, phone })} /><TextField label={t('الإيميل (اختياري)', 'Email (optional)')} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={email => set({ ...f, email })} /><TextField label={t('عنوان التوصيل', 'Delivery address')} autoComplete="street-address" required maxLength={200} value={f.address} onChange={address => set({ ...f, address })} /><Area label={t('شو نكتب على الكرت؟', 'What should the card say?')} rows={2} value={f.note} onChange={note => set({ ...f, note })} /></div>
      <p className="fine">{t('الخطوة الجاية: بتراجع الطلب وبتوقّع وبتدفع. الضريبة بتنضاف هنيك إذا في.', 'Next you review, sign and pay. Any tax is added there.')}</p><footer className="row end"><Button type="submit" kind="main" disabled={busy}>{t('كمّل للدفع', 'Continue to payment')}</Button></footer></form></Modal>}</section>
}

const OCCASIONS = ['wedding', 'engagement', 'henna', 'corporate', 'other'] as const
function Inquiry({ shop, list, onDone, guests, setGuests, day, setDay, palette, setPalette, refTo }: { shop: Shop; list: Chosen[]; onDone(): void; guests: number; setGuests(n: number): void; day: string; setDay(d: string): void; palette: string[]; setPalette(p: string[]): void; refTo: RefObject<HTMLElement | null> }) {
  const { t, tx, lang, date: show } = useApp()
  const api = useApi<WeddingMethods>()
  const { busy, act } = useAction()
  const blank = { name: '', phone: '', email: '', venue: '', style: '', kind: 'wedding' as (typeof OCCASIONS)[number], images: [] as string[] }
  const [f, set] = useState(blank)
  const up = (p: Partial<typeof blank>) => set({ ...f, ...p })
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i + 1)).filter(d => !shop.daysOff.includes(d.getDay())).slice(0, 7)
  const [visitDay, setVisitDay] = useState(days[0] ? dayOf(days[0]) : '')
  const [time, setTime] = useState('')
  const slots = useLoad(async () => (visitDay ? api('site.slots', { slug: shop.slug, date: visitDay }) : []), [visitDay])
  const [done, setDone] = useState<string | null>(null)
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { weekday: 'short', day: 'numeric', month: 'short' })
  const send = () => act(async () => {
    const visit = time ? `${visitDay}T${time}` : null
    await api('site.inquire', { slug: shop.slug, ...f, date: day, guests, palette, visit, items: list.map(toItem) }).catch(e => { setTime(''); void slots.reload(); throw e })
    setDone(visit ?? ''); set(blank); setTime(''); void slots.reload(); onDone()
  })
  return <section className="band tinted" ref={refTo}>{done !== null ? <div className="thanks" role="status"><h2>{t('وصلنا طلبك', 'We have your request')}</h2><p>{done && `${t('منشوفك', 'See you on')} ${show(done.slice(0, 10))} ${t('الساعة', 'at')} ${done.slice(11)}. `}{t('رح نتواصل معك ومعنا أفكار على ألوانك.', 'We will be in touch, with ideas in your colours.')}</p><Button onClick={() => setDone(null)}>{t('طلب جديد', 'New request')}</Button></div>
    : <form className="inquiry" onSubmit={e => { e.preventDefault(); void send() }}><div className="bandhead"><h2>{t('احكيلنا عن يومك', 'Tell us about your day')}</h2><p>{list.length ? t(`معك ${list.length} قطع من التصميم فوق، رح توصلنا مع الطلب.`, `Your ${list.length} chosen pieces are sent with this request.`) : t('ما لازم تختار شي هلأ. منفكر سوا بالاستشارة.', 'No need to choose anything now. We can think it through together.')}</p></div>
      <div className="split"><div><div className="grid2"><Pick label={t('المناسبة', 'Occasion')} value={f.kind} onChange={kind => up({ kind })} items={OCCASIONS.map(id => ({ id, label: tx(KIND[id]) }))} /><TextField label={t('التاريخ (إذا معروف)', 'Date (if you know it)')} type="date" min={dayOf(new Date())} value={day} onChange={setDay} /><NumField label={t('عدد الضيوف', 'Guests')} value={guests} onChange={n => setGuests(Math.min(5000, Math.max(0, Math.round(n))))} /><TextField label={t('المكان', 'Venue')} maxLength={200} value={f.venue} onChange={venue => up({ venue })} />
        <PaletteEditor value={palette} onChange={setPalette} /><Area label={t('شو الجو اللي بدك ياه؟', 'What mood do you have in mind?')} rows={3} value={f.style} onChange={style => up({ style })} /><ImagesEditor max={3} label={t('صور عجبتك (لحد 3)', 'Pictures you like (up to 3)')} value={f.images} onChange={images => up({ images })} /></div></div>
        <div><div className="grid2"><TextField label={t('الاسم', 'Name')} autoComplete="name" required maxLength={100} value={f.name} onChange={name => up({ name })} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" autoComplete="tel" pattern={PHONE} required value={f.phone} onChange={phone => up({ phone })} /><TextField label={t('الإيميل (اختياري)', 'Email (optional)')} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={email => up({ email })} /></div>
          <h3>{t('استشارة مجانية (اختياري)', 'Free consultation (optional)')}</h3><div className="chips" role="group" aria-label={t('اليوم', 'Day')}>{days.map(d => <button key={dayOf(d)} type="button" aria-pressed={visitDay === dayOf(d)} onClick={() => { setVisitDay(dayOf(d)); setTime('') }}>{fmt.format(d)}</button>)}</div>
          <Loaded from={slots}>{s => s.length ? <div className="chips" role="group" aria-label={t('الساعة', 'Time')}>{s.map(x => <button key={x} type="button" dir="ltr" aria-pressed={time === x} onClick={() => setTime(time === x ? '' : x)}>{x}</button>)}</div> : <Empty>{t('هاليوم مليان، جرّب يوم تاني.', 'This day is full. Try another.')}</Empty>}</Loaded>
          <Button type="submit" kind="main" className="full" disabled={busy}>{time ? t('ابعت الطلب واحجز الموعد', 'Send and book the consultation') : t('ابعت الطلب', 'Send the request')}</Button></div></div></form>}</section>
}

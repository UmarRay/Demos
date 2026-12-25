import { addDays, dayOf, fromMm, randomId, type Out } from '@sys/core'
import { Area, Button, Loaded, TextField, UNIT_NAMES, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { CurtainMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { defaultInput } from '../system/engine'
import type { WindowInput } from '../system/input'
import { WindowArt } from './art'
import { WindowFields, useCatalog } from './line'

type Shop = Out<CurtainMethods['site.company']>
export function Site({ slug }: { slug: string }) {
  const api = useApi<CurtainMethods>()
  const shop = useLoad(() => api('site.company', { slug }), [slug])
  const cat = useCatalog(slug)
  return <div className="public"><Loaded from={shop}>{s => <Loaded from={cat}>{c => <Shopfront slug={slug} shop={s} cat={c} />}</Loaded>}</Loaded></div>
}

interface Wanted { key: string; room: string; qty: number; input: WindowInput; price: number | null }
function Shopfront({ slug, shop, cat }: { slug: string; shop: Shop; cat: Catalog }) {
  const { t, tx, lang, setLang, money, toast } = useApp()
  const api = useApi<CurtainMethods>()
  const [input, setInput] = useState<WindowInput | null>(() => (cat.products[0] ? defaultInput(cat, cat.products[0].id, 2400, 2400) : null))
  const [quote, setQuote] = useState<{ price: number | null; problems: { ar: string; en: string }[] } | null>(null)
  const [open, setOpen] = useState(0.4)
  const [list, setList] = useState<Wanted[]>([])
  const book = useRef<HTMLElement>(null)
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!input) return
    let live = true
    api('site.estimate', { slug, input }).then(q => { if (live) setQuote(q) }, () => { if (live) setQuote(null) })
    return () => { live = false }
  }, [input]) // eslint-disable-line
  const product = cat.products.find(p => p.id === input?.productId)
  const color = (i: WindowInput) => cat.fabrics.find(f => f.id === i.fabricId)?.colors.find(c => c.id === i.colorId)?.hex ?? '#cbb595'
  const unit = shop.unit
  const cur = shop.currency
  const sum = list.reduce((n, w) => n + (w.price ?? 0) * w.qty, 0)
  return <>
    <header className="shopbar"><a href={`#site-${slug}`}><b>{tx(shop.name)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
    <main>
      <section className="studio" ref={top}>
        <div className="stage">{input && product ? <WindowArt room look={product.look} color={color(input)} width={input.width} height={input.height} open={open} /> : null}
          <label className="opener"><span>{t('مسكّرة', 'Closed')}</span><input id="site-open" type="range" min="0" max="1" step="0.05" value={open} aria-label={t('افتح وسكّر البرداية', 'Open and close')} onChange={e => setOpen(Number(e.target.value))} /><span>{t('مفتوحة', 'Open')}</span></label></div>
        <div className="maker"><h1>{t('سعّر شباكك هلأ', 'Price your window now')}</h1><p>{tx(shop.intro)}</p>
          {input ? <><WindowFields simple cat={cat} value={input} onChange={setInput} unit={unit} />
            <div className="pricebar"><div>{quote?.problems.length ? quote.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>) : quote ? <strong>{quote.price === null ? t('السعر بعد القياس', 'Priced after measuring') : money(quote.price, cur)}</strong> : <strong>…</strong>}<small>{t('سعر تقديري، والنهائي بعد القياس.', 'An estimate. The final price follows our measuring visit.')}</small></div>
              <Button kind="main" disabled={!quote || quote.problems.length > 0} onClick={() => { setList([...list, { key: randomId(), room: '', qty: 1, input, price: quote!.price }]); toast(t('انضاف لطلبك', 'Added to your request')) }}>{t('ضيفه لطلبي', 'Add to my request')}</Button></div></> : <p>{t('الكتالوج فاضي حالياً.', 'The catalog is empty for now.')}</p>}
        </div></section>
      <section className="band"><h2>{t('شو منعمل', 'What we make')}</h2><div className="range">{cat.products.map(p => { const i = defaultInput(cat, p.id, 1500, 1500); return <button key={p.id} type="button" onClick={() => { setInput({ ...defaultInput(cat, p.id, input?.width ?? 1500, input?.height ?? 1500) }); top.current?.scrollIntoView({ behavior: 'smooth' }) }}><WindowArt look={p.look} color={color(i)} width={1500} height={1500} /><b>{tx(p.name)}</b><span>{tx(p.about)}</span></button> })}</div></section>
      <section className="band tinted" ref={book}><div className="booking"><div><h2>{t('طلبك', 'Your request')}</h2>
        {list.length ? <ul className="wanted">{list.map(w => { const p = cat.products.find(x => x.id === w.input.productId)!; const set = (c: Partial<Wanted>) => setList(list.map(x => (x.key === w.key ? { ...x, ...c } : x))); return <li key={w.key}><WindowArt look={p.look} color={color(w.input)} width={w.input.width} height={w.input.height} />
          <div><b>{tx(p.name)}</b><small>{fromMm(w.input.width, unit)} × {fromMm(w.input.height, unit)} {tx(UNIT_NAMES[unit])}</small><input aria-label={t('الغرفة', 'Room')} placeholder={t('أي غرفة؟', 'Which room?')} maxLength={60} value={w.room} onChange={e => set({ room: e.target.value })} /></div>
          <div className="qty"><button type="button" aria-label={t('أقل', 'Fewer')} onClick={() => w.qty > 1 ? set({ qty: w.qty - 1 }) : setList(list.filter(x => x.key !== w.key))}>−</button><span>{w.qty}</span><button type="button" aria-label={t('أكتر', 'More')} disabled={w.qty >= 50} onClick={() => set({ qty: w.qty + 1 })}>+</button></div>{w.price !== null && <strong>{money(w.price * w.qty, cur)}</strong>}</li> })}</ul>
          : <p>{t('ضيف شباك من فوق، أو احجز زيارة ونحنا منقيس.', 'Add a window above, or just book a visit and we will measure.')}</p>}
        {sum > 0 && <p className="sum">{t('المجموع التقديري', 'Estimated total')} <strong>{money(sum, cur)}</strong></p>}</div>
        <Booking slug={slug} shop={shop} list={list} onDone={() => setList([])} /></div></section>
    </main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer></>
}

function Booking({ slug, shop, list, onDone }: { slug: string; shop: Shop; list: Wanted[]; onDone(): void }) {
  const { t, lang, date: show } = useApp()
  const api = useApi<CurtainMethods>()
  const { busy, act } = useAction()
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i + 1)).filter(d => !shop.daysOff.includes(d.getDay())).slice(0, 8)
  const [day, setDay] = useState(dayOf(days[0]))
  const [time, setTime] = useState('')
  const slots = useLoad(() => api('site.slots', { slug, date: day }), [slug, day])
  const [f, set] = useState({ name: '', phone: '', email: '', address: '', note: '' })
  const [done, setDone] = useState<string | null>(null)
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { weekday: 'short', day: 'numeric', month: 'short' })
  if (done !== null) return <div className="thanks" role="status"><h2>{t('وصلنا طلبك', 'We have your request')}</h2><p>{done ? `${t('منشوفك', 'See you on')} ${show(done.slice(0, 10))} ${t('الساعة', 'at')} ${done.slice(11)}. ` : ''}{t('رح نتواصل معك للتأكيد.', 'We will contact you to confirm.')}</p><Button onClick={() => setDone(null)}>{t('طلب جديد', 'New request')}</Button></div>
  return <form onSubmit={e => { e.preventDefault(); void act(async () => {
    const visit = time ? `${day}T${time}` : null
    await api('site.request', { slug, ...f, visit, windows: list.map(({ room, qty, input }) => ({ room, qty, input })) }).catch(err => { setTime(''); void slots.reload(); throw err })
    setDone(visit ?? ''); set({ name: '', phone: '', email: '', address: '', note: '' }); setTime(''); void slots.reload(); onDone()
  }) }}><h2>{t('احجز زيارة قياس', 'Book a measuring visit')}</h2>
    <div className="chips" role="group" aria-label={t('اليوم', 'Day')}>{days.map(d => <button key={dayOf(d)} type="button" aria-pressed={day === dayOf(d)} onClick={() => { setDay(dayOf(d)); setTime('') }}>{fmt.format(d)}</button>)}</div>
    <Loaded from={slots}>{free => free.length ? <div className="chips" role="group" aria-label={t('الساعة', 'Time')}>{free.map(s => <button key={s} type="button" dir="ltr" aria-pressed={time === s} onClick={() => setTime(time === s ? '' : s)}>{s}</button>)}</div> : <p>{t('هاليوم مليان، جرّب يوم تاني.', 'This day is full. Try another.')}</p>}</Loaded>
    <div className="grid2"><TextField label={t('الاسم', 'Name')} autoComplete="name" value={f.name} onChange={name => set({ ...f, name })} required maxLength={100} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" autoComplete="tel" pattern="[+0-9][0-9 ()\-]{5,24}" value={f.phone} onChange={phone => set({ ...f, phone })} required /><TextField label={t('الإيميل (اختياري)', 'Email (optional)')} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={email => set({ ...f, email })} /><TextField label={t('العنوان', 'Address')} autoComplete="street-address" value={f.address} onChange={address => set({ ...f, address })} maxLength={200} /><Area label={t('ملاحظات', 'Notes')} rows={2} value={f.note} onChange={note => set({ ...f, note })} /></div>
    <Button type="submit" kind="main" disabled={busy || (!time && !list.length)}>{time ? t('احجز الموعد', 'Book the visit') : t('ابعت الطلب بلا موعد', 'Send without a visit')}</Button></form>
}

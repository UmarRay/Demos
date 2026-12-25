import { randomId, type Out, type Text } from '@sys/core'
import { Booking, Button, Check, Loaded, useApi, useApp, useLoad } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { CounterMethods } from '../system'
import type { Catalog, Material } from '../system/catalog'
import { defaultInput, switchStone } from '../system/engine'
import type { CounterInput } from '../system/input'
import { Board } from './board'
import { Kitchen } from './kitchen'
import { CounterPicture, ProfilePicker, StonePicker, ThicknessPick, useStone } from './line'
import { Swatch, useCatalog } from './stone'

type Shop = Out<CounterMethods['site.company']>
export function Site({ slug }: { slug: string }) {
  const api = useApi<CounterMethods>()
  const shop = useLoad(() => api('site.company', { slug }), [slug])
  const cat = useCatalog(slug)
  return <div className="public"><Loaded from={shop}>{s => <Loaded from={cat}>{c => <Shopfront slug={slug} shop={s} cat={c} />}</Loaded>}</Loaded></div>
}
interface Wanted { key: string; room: string; input: CounterInput; price: number | null; title: Text }

function Shopfront({ slug, shop, cat }: { slug: string; shop: Shop; cat: Catalog }) {
  const { t, tx, lang, setLang, money } = useApp()
  const [list, setList] = useState<Wanted[]>([])
  const [input, setInput] = useState(() => defaultInput(cat, cat.templates[0]?.pieces))
  const top = useRef<HTMLElement>(null)
  const sum = list.reduce((n, w) => n + (w.price ?? 0), 0)
  return <>
    <header className="shopbar"><a href={`#site-${slug}`}><b>{tx(shop.name)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
    <main>
      {input ? <Studio slug={slug} shop={shop} cat={cat} input={input} setInput={setInput} top={top} onAdd={w => setList([...list, w])} /> : <section className="band"><h1>{tx(shop.name)}</h1><p>{tx(shop.intro)}</p></section>}
      {cat.materials.length > 0 && <section className="band"><h2>{t('الأحجار اللي منشتغل فيها', 'Stones we work with')}</h2>{cat.materials.map(m => <div key={m.id} className="gallery"><div><h3>{tx(m.name)}</h3><p>{tx(m.about)}</p></div><div className="range">{m.colors.map(c => <button key={c.id} type="button" onClick={() => { if (input) setInput(switchStone(cat, input, m.id, c.id)); top.current?.scrollIntoView({ behavior: 'smooth' }) }}><Swatch m={m} c={c} slug={slug} /><b>{tx(c.name)}</b></button>)}</div></div>)}</section>}
      <section className="band tinted"><div className="booking"><div><h2>{t('طلبك', 'Your request')}</h2>
        {list.length ? <ul className="wanted">{list.map(w => <li key={w.key}><CounterPicture input={w.input} cat={cat} slug={slug} /><div><b>{tx(w.title)}</b><input aria-label={t('المكان', 'Room')} placeholder={t('مطبخ؟ حمام؟', 'Kitchen? Bathroom?')} maxLength={60} value={w.room} onChange={e => setList(list.map(x => (x.key === w.key ? { ...x, room: e.target.value } : x)))} /></div>{w.price !== null && <strong>{money(w.price, shop.currency)}</strong>}<Button small kind="danger" onClick={() => setList(list.filter(x => x.key !== w.key))}>{t('شيله', 'Remove')}</Button></li>)}</ul>
          : <p>{t('ضيف مطبخك من فوق، أو احجز زيارة ونحنا منقيس.', 'Add your kitchen above, or just book a visit and we will measure.')}</p>}
        {sum > 0 && <p className="sum">{t('المجموع التقديري', 'Estimated total')} <strong>{money(sum, shop.currency)}</strong></p>}</div>
        <Booking slug={slug} shop={shop} lines={list.map(({ room, input }) => ({ room, qty: 1, input }))} onDone={() => setList([])} /></div></section>
    </main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer></>
}

function Studio({ slug, shop, cat, input, setInput, top, onAdd }: { slug: string; shop: Shop; cat: Catalog; input: CounterInput; setInput(i: CounterInput): void; top: React.RefObject<HTMLElement | null>; onAdd(w: Wanted): void }) {
  const { t, tx, money, toast } = useApp()
  const api = useApi<CounterMethods>()
  const [quote, setQuote] = useState<{ price: number | null; problems: Text[]; title: Text } | null>(null)
  const s = useStone(cat, input, slug), m = cat.materials.find(x => x.id === input.materialId)
  useEffect(() => {
    let live = true
    const wait = setTimeout(() => api('site.estimate', { slug, input }).then(q => { if (live) setQuote(q) }, () => { if (live) setQuote(null) }), 150)
    return () => { live = false; clearTimeout(wait) }
  }, [input]) // eslint-disable-line
  return <section className="studio" ref={top}>
    <div className="stage"><Kitchen {...s} pieces={input.pieces} thickness={input.thickness} />
      <div className="pricebar" role="status"><div>{quote?.problems.length ? quote.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>) : <strong>{!quote ? '…' : quote.price === null ? t('السعر بعد القياس', 'Priced after measuring') : money(quote.price, shop.currency)}</strong>}<small>{t('سعر تقديري، والنهائي بعد القياس.', 'An estimate. The final price follows our measuring visit.')}</small></div>
        <Button kind="main" disabled={!quote || quote.problems.length > 0} onClick={() => { onAdd({ key: randomId(), room: '', input, price: quote!.price, title: quote!.title }); toast(t('انضاف لطلبك', 'Added to your request')) }}>{t('ضيفه لطلبي', 'Add to my request')}</Button></div></div>
    <div className="maker"><h1>{t('صمّم سطح مطبخك واعرف سعره', 'Design your counter, see its price')}</h1><p>{tx(shop.intro)}</p>
      {cat.templates.length > 0 && <><h2>{t('شكل المطبخ', 'Kitchen shape')}</h2><div className="shapes">{cat.templates.map(x => { const i = defaultInput(cat, x.pieces)!; return <button key={x.id} type="button" onClick={() => setInput({ ...input, pieces: i.pieces, layout: {} })}><CounterPicture input={{ ...input, pieces: i.pieces, layout: {} }} cat={cat} slug={slug} /><span>{tx(x.name)}</span></button> })}</div></>}
      <h2>{t('الحجر', 'Stone')}</h2><StonePicker cat={cat} slug={slug} value={input} onPick={(a, b) => setInput(switchStone(cat, input, a, b))} />
      {m && m.thicknesses.length > 1 && <ThicknessPick m={m} value={input.thickness} onChange={thickness => setInput({ ...input, thickness })} />}
      {cat.edges.length > 0 && <><h2>{t('الحافة', 'Edge')}</h2><ProfilePicker cat={cat} value={input.profile} onChange={profile => setInput({ ...input, profile })} /></>}
      <h2>{t('المقاسات والفتحات', 'Sizes and openings')}</h2><Board simple input={input} cat={cat} material={(m ?? s.material) as Material} color={s.color} photo={s.photo} unit={shop.unit} onChange={setInput} />
      {cat.extras.length > 0 && <><h2>{t('خدمات', 'Services')}</h2><div className="row">{cat.extras.map(e => <Check key={e.id} label={tx(e.name)} value={input.extras.includes(e.id)} onChange={on => setInput({ ...input, extras: on ? [...input.extras, e.id] : input.extras.filter(x => x !== e.id) })} />)}</div></>}
    </div></section>
}

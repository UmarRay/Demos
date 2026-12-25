import { fromMm, randomId, type Client, type Out, type Text } from '@sys/core'
import { Badge, Booking, Button, Empty, Loaded, ORDER, QUOTE, StateBadge, TextField, UNIT_NAMES, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { WindowMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { shapeInput } from '../system/engine'
import type { UnitInput } from '../system/input'
import { Designer, ShapeIcon, ShapePick, SystemPick, switchSystem } from './designer'
import { UnitDrawing } from './drawing'
import { useCatalog } from './line'

type Shop = Out<WindowMethods['site.company']>
interface Answer { price: number | null; list?: number; problems: Text[]; title: Text; uw: number; rw: number; kg: number }
interface Wanted { key: string; room: string; qty: number; input: UnitInput; price: number | null; title: Text }

export function Site({ slug }: { slug: string }) {
  const [, , door, token] = useRoute()
  const api = useApi<WindowMethods>()
  const shop = useLoad(() => api('site.company', { slug }), [slug])
  const cat = useCatalog(slug)
  return <div className="public"><Loaded from={shop}>{s => <Loaded from={cat}>{c => door === 'partner' && token ? <Portal slug={slug} token={token} shop={s} cat={c} /> : <Shopfront slug={slug} shop={s} cat={c} />}</Loaded>}</Loaded></div>
}
const Top = ({ shop, slug, children }: { shop: Shop; slug: string; children?: React.ReactNode }) => { const { tx, lang, setLang } = useApp(); return <header className="shopbar"><a href={`#site-${slug}`}><b>{tx(shop.name)}</b></a><div className="row">{children}<button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></div></header> }
const Foot = ({ shop }: { shop: Shop }) => { const { tx } = useApp(); return <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer> }

/** Asks for the price of the drawing on screen, a moment after the last change. */
function usePrice(input: UnitInput | null, ask: (i: UnitInput) => Promise<Answer>) {
  const [answer, set] = useState<Answer | null>(null)
  useEffect(() => {
    if (!input) return
    let live = true
    const wait = setTimeout(() => ask(input).then(a => { if (live) set(a) }, () => { if (live) set(null) }), 120)
    return () => { live = false; clearTimeout(wait) }
  }, [input]) // eslint-disable-line
  return answer
}
const first = (cat: Catalog) => (cat.systems[0] ? shapeInput(cat, cat.systems[0].id, 'three') : null)

function Studio({ cat, shop, input, setInput, answer, add, note }: { cat: Catalog; shop: Shop; input: UnitInput; setInput(i: UnitInput): void; answer: Answer | null; add(): void; note: string }) {
  const { t, tx, money } = useApp()
  return <div className="studio"><SystemPick cat={cat} value={input} onChange={setInput} /><ShapePick cat={cat} value={input} onChange={setInput} /><Designer simple cat={cat} value={input} onChange={setInput} unit={shop.unit} />
    <div className="pricebar" aria-live="polite">{answer?.problems.length ? <div>{answer.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>)}</div> : <><div><strong>{!answer ? '…' : answer.price === null ? t('السعر بعد القياس', 'Priced after measuring') : money(answer.price, shop.currency)}</strong>{answer?.list !== undefined && answer.list !== answer.price && <s>{money(answer.list, shop.currency)}</s>}<small>{note}</small></div>
      {answer && <ul className="values"><li><b dir="ltr">Uw {answer.uw.toFixed(2)}</b><small>{t('عزل الحرارة، الأقل أحسن', 'heat loss, lower is better')}</small></li><li><b dir="ltr">{answer.rw} dB</b><small>{t('عزل الصوت', 'sound insulation')}</small></li></ul>}</>}
      <Button kind="main" disabled={!answer || answer.problems.length > 0} onClick={add}>{t('ضيفه للقائمة', 'Add to list')}</Button></div></div>
}
function List({ cat, shop, list, setList, edit, empty }: { cat: Catalog; shop: Shop; list: Wanted[]; setList(l: Wanted[]): void; edit(i: UnitInput): void; empty: string }) {
  const { t, tx, money } = useApp()
  const sum = list.reduce((n, w) => n + (w.price ?? 0) * w.qty, 0)
  if (!list.length) return <p className="muted">{empty}</p>
  return <><ul className="wanted">{list.map(w => { const set = (c: Partial<Wanted>) => setList(list.map(x => (x.key === w.key ? { ...x, ...c } : x))); return <li key={w.key}><UnitDrawing cat={cat} input={w.input} />
    <div><b>{tx(w.title)}</b><small><bdi>{fromMm(w.input.width, shop.unit)} × {fromMm(w.input.height, shop.unit)}</bdi> {tx(UNIT_NAMES[shop.unit])} · <button type="button" className="inline" onClick={() => edit(w.input)}>{t('ابدأ منه رسمة جديدة', 'Start a new one from this')}</button></small><input aria-label={t('المكان', 'Room')} placeholder={t('وين رح يتركب؟', 'Where does it go?')} maxLength={60} value={w.room} onChange={e => set({ room: e.target.value })} /></div>
    <div className="qty"><button type="button" aria-label={t('أقل', 'Fewer')} onClick={() => (w.qty > 1 ? set({ qty: w.qty - 1 }) : setList(list.filter(x => x.key !== w.key)))}>−</button><span>{w.qty}</span><button type="button" aria-label={t('أكتر', 'More')} disabled={w.qty >= 50} onClick={() => set({ qty: w.qty + 1 })}>+</button></div>{w.price !== null && <strong>{money(w.price * w.qty, shop.currency)}</strong>}</li> })}</ul>
    {sum > 0 && <p className="sum">{t('المجموع', 'Total')} <strong>{money(sum, shop.currency)}</strong></p>}</>
}

function Shopfront({ slug, shop, cat }: { slug: string; shop: Shop; cat: Catalog }) {
  const { t, tx, toast } = useApp()
  const api = useApi<WindowMethods>()
  const [input, setInput] = useState<UnitInput | null>(() => first(cat))
  const [list, setList] = useState<Wanted[]>([])
  const answer = usePrice(input, i => api('site.estimate', { slug, input: i }))
  const top = useRef<HTMLElement>(null)
  const show = (i: UnitInput) => { setInput(i); top.current?.scrollIntoView({ behavior: 'smooth' }) }
  return <><Top shop={shop} slug={slug}><a className="jump" href={`#site-${slug}`} onClick={e => { e.preventDefault(); document.getElementById('request')?.scrollIntoView({ behavior: 'smooth' }) }}>{t('طلبك', 'Your request')} ({list.reduce((n, w) => n + w.qty, 0)})</a></Top>
    <main><section className="hero" ref={top}><header><h1>{t('ارسم شباكك، والسعر قدّامك', 'Draw your window, see its price')}</h1><p>{tx(shop.intro)}</p></header>
      {input ? <Studio cat={cat} shop={shop} input={input} setInput={setInput} answer={answer} note={t('سعر تقديري، والنهائي بعد القياس.', 'An estimate. The final price follows our measuring visit.')} add={() => { setList([...list, { key: randomId(), room: '', qty: 1, input, price: answer!.price, title: answer!.title }]); toast(t('انضاف لطلبك', 'Added to your request')) }} /> : <Empty>{t('الكتالوج فاضي حالياً.', 'The catalog is empty for now.')}</Empty>}</section>
      <section className="band"><h2>{t('أنظمتنا', 'Our systems')}</h2><div className="range">{cat.systems.map(s => { const best = Math.min(...cat.glass.filter(g => g.kind === 'glass' && g.mm >= s.glassMin && g.mm <= s.glassMax).map(g => g.ug)); return <article key={s.id}><ShapeIcon cat={cat} systemId={s.id} shape={s.kind === 'sliding' ? 'slide2' : s.material === 'pvc' ? 'three' : 'doorside'} /><h3>{tx(s.name)}</h3><p>{tx(s.about)}</p>
        <dl><div><dt>{t('عمق البروفيل', 'Profile depth')}</dt><dd>{s.depth} {t('مم', 'mm')}</dd></div><div><dt>{t('أفضل زجاج', 'Best glass')}</dt><dd dir="ltr">Ug {best}</dd></div><div><dt>{t('أكبر عرض', 'Up to')}</dt><dd>{s.maxW / 1000} {t('م', 'm')}</dd></div></dl><Button onClick={() => show(input ? switchSystem(cat, input, s.id) : shapeInput(cat, s.id, ''))}>{t('ارسم فيه', 'Draw with it')}</Button></article> })}</div></section>
      <section className="band tinted" id="request"><div className="booking"><div><h2>{t('طلبك', 'Your request')}</h2><List cat={cat} shop={shop} list={list} setList={setList} edit={show} empty={t('ضيف شباك من فوق، أو احجز زيارة ونحنا منقيس.', 'Add a window above, or just book a visit and we will measure.')} /></div>
        <Booking slug={slug} shop={shop} lines={list.map(({ room, qty, input }) => ({ room, qty, input }))} onDone={() => setList([])} /></div></section></main><Foot shop={shop} /></>
}

function Portal({ slug, token, shop, cat }: { slug: string; token: string; shop: Shop; cat: Catalog }) {
  const { t, tx, money, date } = useApp()
  const api = useApi<WindowMethods>() as Client<WindowMethods>
  const data = useLoad(() => api('partner.get', { slug, token }), [slug, token])
  const { busy, act } = useAction()
  const [input, setInput] = useState<UnitInput | null>(() => first(cat))
  const [list, setList] = useState<Wanted[]>([])
  const [reference, setReference] = useState('')
  const [sent, setSent] = useState<string | null>(null)
  const answer = usePrice(input, i => api('partner.price', { slug, token, input: i }))
  const send = () => act(async () => { const { number } = await api('partner.submit', { slug, token, reference, lines: list.map(({ room, qty, input }) => ({ room, qty, input })) }); setSent(number); setList([]); setReference(''); await data.reload() })
  return <Loaded from={data}>{d => <><Top shop={shop} slug={slug}><span className="jump">{d.name}</span></Top>
    <main><section className="hero"><header><h1>{t(`أهلين ${d.name}`, `Hello ${d.name}`)}</h1><p>{t(`ارسم طلبيتك وابعتها. أسعارك بعد خصم ${d.discountPct}%.`, `Draw your order and send it. Your prices include your ${d.discountPct}% discount.`)}</p></header>
      {input && <Studio cat={cat} shop={shop} input={input} setInput={setInput} answer={answer} note={t('سعرك للقطعة، قبل الضريبة.', 'Your price each, before tax.')} add={() => { setSent(null); setList([...list, { key: randomId(), room: '', qty: 1, input, price: answer!.price, title: answer!.title }]) }} />}</section>
      <section className="band tinted"><div className="booking"><div><h2>{t('الطلبية الجديدة', 'New order')}</h2>{sent && <p className="notice" role="status">{t(`وصلتنا الطلبية ${sent}. منراجعها ومنأكدها، وبتشوف حالتها هون.`, `We have your order ${sent}. We will check and confirm it, and you can follow it here.`)}</p>}
          <List cat={cat} shop={shop} list={list} setList={setList} edit={setInput} empty={t('ضيف القطع من فوق.', 'Add units above.')} />
          {list.length > 0 && <form onSubmit={e => { e.preventDefault(); void send() }}><TextField label={t('اسم المشروع عندك', 'Your project name')} maxLength={120} value={reference} onChange={setReference} /><Button type="submit" kind="main" disabled={busy}>{t('ابعت الطلبية', 'Send the order')}</Button></form>}</div>
        <div><h2>{t('طلبياتك', 'Your orders')}</h2>{d.list.length ? <ul className="feed">{d.list.map(o => <li key={o.number}><div><b><bdi>{o.number}</bdi></b> {o.note}<small>{date(o.createdAt)} · {money(o.total, o.currency)}</small></div>{o.stage ? <Badge tone="good">{tx(ORDER[o.stage])}</Badge> : o.state === 'draft' ? <Badge tone="warn">{t('عم نراجعها', 'Being checked')}</Badge> : <StateBadge map={QUOTE} k={o.state} />}{o.link && <a href={`#q-${o.link}`}>{t('افتح', 'Open')}</a>}</li>)}</ul> : <p className="muted">{t('ما في طلبيات لسا.', 'No orders yet.')}</p>}</div></div></section></main><Foot shop={shop} /></>}</Loaded>
}

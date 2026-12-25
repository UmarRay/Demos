import type { Out, Text } from '@sys/core'
import { Area, Booking, Button, Empty, Loaded, Pick, TextField, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { StandMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { m } from '../system/engine'
import { conceive, emptyBrief } from '../system/generate'
import type { Brief, Design } from '../system/input'
import { NEED, Ticks } from './brief'
import { ColorField, LogoField, SizeFields, useCatalog, useModel } from './fields'
import { PlanDrawing } from './plan'
import { Snap, Stage } from './stage'
import { modelOf } from './three/model'

type Shop = Out<StandMethods['site.company']>
const MAX = 4
/** #site-<name> is the shop, #site-<name>-show-<project>-<token> the ideas made for one customer. */
export function Site({ slug }: { slug: string }) {
  const [, , page, id, token] = useRoute()
  return <div className="public">{page === 'show' && id && token ? <Show slug={slug} id={id} token={token} key={id} /> : <Shopfront slug={slug} />}</div>
}
function Bar({ slug, name }: { slug: string; name: Text }) {
  const { tx, lang, setLang } = useApp()
  return <header className="shopbar"><a href={`#site-${slug}`}><b>{tx(name)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
}
function Shopfront({ slug }: { slug: string }) {
  const api = useApi<StandMethods>()
  const shop = useLoad(() => api('site.company', { slug }), [slug])
  const cat = useCatalog(slug)
  return <Loaded from={shop}>{s => <><Bar slug={slug} name={s.name} /><Loaded from={cat}>{c => <Studio slug={slug} shop={s} cat={c} />}</Loaded></>}</Loaded>
}

interface Saved { key: string; brief: Brief; design: Design; price: number | null }
function Studio({ slug, shop, cat: all }: { slug: string; shop: Shop; cat: Catalog }) {
  const { t, tx, money, toast } = useApp()
  const api = useApi<StandMethods>()
  /** Saved stands may use staff-only parts, so the catalog carries them, but visitors are offered only the public ones. */
  const cat = useMemo<Catalog>(() => ({ ...all, builds: all.builds.filter(b => b.active && b.isPublic), items: all.items.filter(i => i.active && i.isPublic) }), [all])
  const [b, set] = useState<Brief>(() => ({ ...emptyBrief(), brand: t('اسم شركتك', 'Your brand'), needs: ['reception', 'screens', 'products', 'meeting'] }))
  const [n, setN] = useState(0)
  const [list, setList] = useState<Saved[]>([])
  const [quote, setQuote] = useState<{ price: number | null; problems: Text[] } | null>(null)
  const top = useRef<HTMLElement>(null)
  const book = useRef<HTMLElement>(null)
  const up = (p: Partial<Brief>) => set({ ...b, ...p })
  const text = JSON.stringify(b)
  const ideas = useMemo(() => (cat.builds.length ? conceive(cat, b, 5) : []), [cat, text]) // eslint-disable-line
  const design = ideas[n]
  const model = useModel(cat, design)
  useEffect(() => {
    if (!design) return
    let live = true
    setQuote(null)
    const wait = setTimeout(() => api('site.estimate', { slug, design }).then(q => { if (live) setQuote(q) }, () => { if (live) setQuote(null) }), 250)
    return () => { live = false; clearTimeout(wait) }
  }, [text, n]) // eslint-disable-line
  if (!design || !model) return <Empty>{t('الكتالوج فاضي حالياً.', 'The catalog is empty for now.')}</Empty>
  const key = JSON.stringify(design)
  const kept = list.some(x => x.key === key)
  const lines = (list.length ? list : [{ brief: b, design }]).map((x, i) => ({ room: `${i + 1}`, qty: 1, input: { design: x.design, brief: x.brief } }))
  return <>
    <main>
      <section className="studio" ref={top}>
        <div className="view"><Stage model={model} />
          <ul className="ideas" aria-label={t('أفكار لستاندك', 'Ideas for your stand')}>{ideas.map((d, i) => <li key={i}><button type="button" aria-pressed={i === n} aria-label={`${t('فكرة', 'Idea')} ${i + 1}`} onClick={() => setN(i)}><Snap model={modelOf(cat, d)} /></button></li>)}</ul></div>
        <div className="maker"><h1>{t('شوف ستاندك قبل ما ينبنى', 'See your stand before it is built')}</h1><p>{tx(shop.intro)}</p>
          <TextField label={t('الاسم على الستاند', 'Name on the stand')} value={b.brand} maxLength={40} onChange={brand => up({ brand })} />
          <div className="row brandrow"><LogoField value={b.logo} onChange={logo => up({ logo })} /><ColorField label={t('أساسي', 'Main')} value={b.main} onChange={main => up({ main })} /><ColorField label={t('تاني', 'Second')} value={b.accent} onChange={accent => up({ accent })} /></div>
          <SizeFields value={b} unit={shop.unit} onChange={up} />
          {cat.builds.length > 1 && <Pick label={t('نوع البناء', 'Build type')} value={b.buildId} onChange={buildId => up({ buildId })} items={[{ id: '', label: t('حسب الأنسب', 'Whatever suits best') }, ...cat.builds.map(x => ({ id: x.id, label: tx(x.name) }))]} />}
          <Ticks title={t('شو لازم يكون فيه؟', 'What should it have?')} all={NEED} value={b.needs} onChange={needs => up({ needs })} />
          <div className="pricebar"><div>{quote ? <strong>{quote.price === null ? t('السعر بعد ما نحكي', 'Priced after we talk') : money(quote.price, shop.currency)}</strong> : <strong>…</strong>}{quote?.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>)}<small>{t('سعر تقديري. النهائي بعد ما نشوف شروط المعرض.', 'An estimate. The final price follows the show’s rules.')}</small></div>
            <Button kind="main" disabled={!quote || kept || list.length >= MAX} onClick={() => { setList([...list, { key, brief: b, design, price: quote!.price }]); toast(t('انضافت لطلبك', 'Added to your request')) }}>{kept ? t('بطلبك', 'In your request') : t('عجبتني، ضيفها', 'I like it, add it')}</Button></div>
          <p className="muted">{t('الأفكار بتطلع بقواعد ثابتة من كتالوجنا، مو ذكاء اصطناعي.', 'Ideas follow fixed rules over our catalog. They are not made by AI.')}</p>
        </div></section>
      <section className="band tinted" ref={book}><div className="booking"><div><h2>{t('طلبك', 'Your request')}</h2>
        {list.length ? <ul className="wanted">{list.map((w, i) => <li key={w.key}><Snap model={modelOf(all, w.design)} /><div><b>{w.brief.brand || t('ستاند', 'Stand')}</b><small>{m(w.design.width)} × {m(w.design.depth)} {t('م', 'm')}</small>{w.price !== null && <strong>{money(w.price, shop.currency)}</strong>}</div><Button small kind="quiet" onClick={() => setList(list.filter((_, k) => k !== i))}>{t('شيلها', 'Remove')}</Button></li>)}</ul>
          : <p>{t('رح نبعت مع طلبك الفكرة اللي عم تشوفها فوق. وفيك تضيف لحد 4 أفكار.', 'We will attach the idea you are looking at above. You can add up to 4.')}</p>}
        <div className="grid2"><TextField label={t('لأي معرض؟', 'For which show?')} value={b.event} maxLength={200} onChange={event => { up({ event }); setList(list.map(x => ({ ...x, brief: { ...x.brief, event } }))) }} /><TextField label={t('يوم تسليم الستاند', 'Handover day')} type="date" value={b.handover} onChange={handover => { up({ handover }); setList(list.map(x => ({ ...x, brief: { ...x.brief, handover } }))) }} /></div></div>
        <Booking slug={slug} shop={shop} lines={lines} onDone={() => setList([])} /></div></section>
    </main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer></>
}

/** The ideas a customer was sent: turn each one, pick one, or say what to change. */
function Show({ slug, id, token }: { slug: string; id: string; token: string }) {
  const { t, date } = useApp()
  const api = useApi<StandMethods>()
  const data = useLoad(() => api('site.present', { id, token }), [id, token])
  const cat = useCatalog(slug)
  const { busy, act } = useAction()
  const [pick, setPick] = useState('')
  const [say, setSay] = useState('')
  return <Loaded from={data}>{d => <><Bar slug={slug} name={d.company.name} /><Loaded from={cat}>{c => {
    const idea = d.concepts.find(x => x.id === (pick || d.chosenId)) ?? d.concepts[0]
    const mine = idea && idea.id === d.chosenId
    return <main className="show">
      <header><h1>{t(`أفكار ستاند ${d.customer}`, `Stand ideas for ${d.customer}`)}</h1><p>{[d.event || d.name, d.venue, d.from && `${date(d.from)} – ${date(d.to)}`].filter(Boolean).join(' · ')}</p></header>
      {!idea ? <Empty>{t('عم نجهّز أفكار جديدة، ارجع لهون بعد شوي.', 'We are preparing new ideas. Please check back soon.')}</Empty> : <>
        <Turn cat={c} design={idea.design} watermark={d.watermark} />
        <ul className="ideas" aria-label={t('الأفكار', 'Ideas')}>{d.concepts.map(x => <li key={x.id}><button type="button" aria-pressed={x.id === idea.id} onClick={() => setPick(x.id)}><Snap model={modelOf(c, x.design)} /><b>{t('فكرة', 'Idea')} {x.name}</b>{x.id === d.chosenId && <small>{t('اختيارك', 'Your choice')}</small>}</button></li>)}</ul>
        <div className="showfoot"><section>
          <h2>{t('فكرة', 'Idea')} {idea.name}</h2><p>{m(idea.design.width)} × {m(idea.design.depth)} {t('م', 'm')}، {t('ارتفاع', 'height')} {m(idea.design.height)} {t('م', 'm')}</p>
          {d.closed ? <p className="notice">{t('هالمشروع صار بمرحلة العرض. لأي تعديل اكتبلنا.', 'This project has moved on to a quote. Write to us for any change.')}</p>
            : mine ? <p className="notice good">{t('هي اختيارك. رح نجهّز عرض السعر عليها، وفيك تغيّر رأيك لوقتها.', 'This is your choice. We will quote it, and you can change your mind until then.')}</p>
              : <Button kind="main" disabled={busy} onClick={() => act(async () => { await api('site.choose', { id, token, conceptId: idea.id }); setPick(idea.id); await data.reload() }, t('وصلنا اختيارك', 'We have your choice'))}>{t(`اختار الفكرة ${idea.name}`, `Choose idea ${idea.name}`)}</Button>}
          {idea.photos.map((x, i) => <figure key={i}><img src={x} alt={t('صورة مولّدة بالذكاء الاصطناعي', 'AI-generated picture')} /><figcaption>{t('صورة مولّدة بالذكاء الاصطناعي', 'AI-generated picture')}</figcaption></figure>)}
          <details><summary>{t('المخطط الأرضي', 'Floor plan')}</summary><PlanDrawing model={modelOf(c, idea.design)} /></details></section>
          <section><h2>{t('شو بتحب نغيّر؟', 'What would you change?')}</h2>{d.messages.length > 0 && <ul className="chat">{d.messages.map((x, i) => <li key={i} className={x.from === 'customer' ? 'staff' : 'customer'}>{x.text}<small>{x.by} · {date(x.at)}</small></li>)}</ul>}
            <form onSubmit={e => { e.preventDefault(); void act(async () => { await api('site.comment', { id, token, text: d.concepts.length > 1 ? `${idea.name}: ${say}` : say }); setSay(''); await data.reload() }, t('وصل تعليقك', 'Comment sent')) }}><Area label={t(`تعليقك على الفكرة ${idea.name}`, `Your comment on idea ${idea.name}`)} value={say} onChange={v => setSay(v.slice(0, 900))} /><Button type="submit" disabled={busy || !say.trim()}>{t('ابعت', 'Send')}</Button></form></section></div></>}
    </main> }}</Loaded>
    <footer className="shopfoot"><span dir="ltr">{d.company.phone}</span><span>{d.number}</span></footer></>}</Loaded>
}
function Turn({ cat, design, watermark }: { cat: Catalog; design: Design; watermark: string }) {
  const { tx } = useApp()
  const model = useModel(cat, design)!
  return <Stage model={model} watermark={watermark} pieces={model.plan.pieces.map(x => tx(cat.items.find(i => i.id === x.itemId)?.name))} />
}

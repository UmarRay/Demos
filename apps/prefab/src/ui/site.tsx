import type { Out } from '@sys/core'
import { Booking, Button, Loaded, Modal, TextField, linkTo, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { PrefabMethods } from '../system'
import { defaultDesign } from '../system/engine'
import type { Design } from '../system/input'
import type { Shown } from '../system/methods'
import { HouseArt } from './art'
import { Designer } from './designer'
import { RegionField } from './line'
import { useCatalog } from './parts'
import type { Catalog } from './types'

type Company = Out<PrefabMethods['site.company']>
type Shop = Out<PrefabMethods['site.shop']>
type Estimate = Out<PrefabMethods['site.estimate']>
interface Kept { id: string; key: string; name: string; input: Design }

/** #site-<shop>[-<dealer code>][-<saved design>]. 'direct' stands for "no dealer". */
export function Site({ slug }: { slug: string }) {
  const api = useApi<PrefabMethods>()
  const [, , who = '', design = ''] = useRoute()
  const dealer = who === 'direct' ? '' : who
  const cat = useCatalog(slug)
  const page = useLoad(async () => {
    const [company, shop, saved] = await Promise.all([api('site.company', { slug }), api('site.shop', { slug, dealer }), design ? api('site.design', { slug, id: design }) : null])
    return { company, shop, saved }
  }, [slug, dealer, design])
  return <div className="public"><Loaded from={page}>{p => <Loaded from={cat}>{c => c.models.some(m => m.active)
    ? <Shopfront key={`${dealer} ${p.saved?.id}`} slug={slug} code={dealer} company={p.company} shop={p.shop} saved={p.saved} cat={c} />
    : <Closed company={p.company} />}</Loaded>}</Loaded></div>
}
function Closed({ company }: { company: Company }) {
  const { t, tx } = useApp()
  return <main className="band"><h1>{tx(company.name)}</h1><p>{t('الكتالوج فاضي حالياً. احكي معنا:', 'The catalog is empty for now. Contact us:')} <span dir="ltr">{company.phone}</span></p></main>
}

/** Saved designs stay on this device, with the keys that allow changing them. */
function useKept(slug: string) {
  const box = `rahba-designs-${slug}`
  const [list, set] = useState<Kept[]>(() => { try { return JSON.parse(localStorage.getItem(box) ?? '[]') } catch { return [] } })
  const save = (next: Kept[]) => { set(next); try { localStorage.setItem(box, JSON.stringify(next)) } catch { /* storage may be off: the link still works */ } }
  return { list, add: (k: Kept) => save([k, ...list.filter(x => x.id !== k.id)].slice(0, 12)), drop: (id: string) => save(list.filter(x => x.id !== id)) }
}

function Price({ shown, currency, months }: { shown: Shown; currency: string; months?: boolean }) {
  const { t, money } = useApp()
  if (shown.kind === 'hidden') return <strong className="words">{t('السعر بيوصلك مع العرض', 'We send the price with your quote')}</strong>
  return <><strong>{shown.kind === 'range' ? `${money(shown.price, currency)} – ${money(shown.high, currency)}` : money(shown.price, currency)}</strong>
    {months && shown.rent.length > 0 && <small>{t('تقسيط تقديري:', 'Estimated instalments:')} {shown.rent.map(r => `${money(r.amount, currency)} × ${r.months}`).join(t(' أو ', ' or '))} {t('شهر', 'months')}</small>}</>
}

function Shopfront({ slug, code, company, shop, saved, cat }: { slug: string; code: string; company: Company; shop: Shop; saved: { id: string; name: string; input: Design } | null; cat: Catalog }) {
  const { t, tx, lang, setLang, toast, installed } = useApp()
  const api = useApi<PrefabMethods>()
  const { busy, act } = useAction()
  const kept = useKept(slug)
  const regions = shop.dealer?.regionIds.length ? cat.regions.filter(r => shop.dealer!.regionIds.includes(r.id)) : cat.regions
  const start = () => saved?.input ?? (shop.plans[0] ? { ...shop.plans[0].input, regionId: regions.length === 1 ? regions[0].id : '' } : defaultDesign(cat, cat.models.find(m => m.active)!.id))
  const [d, setD] = useState<Design>(start)
  const [round, setRound] = useState(0)
  const [mine, setMine] = useState<{ id: string; key: string; name: string }>(() => ({ id: saved?.id ?? '', key: kept.list.find(k => k.id === saved?.id)?.key ?? '', name: saved?.name ?? '' }))
  const [quote, setQuote] = useState<Estimate | null>(null)
  const [failed, setFailed] = useState(false)
  const [sharing, setSharing] = useState<'name' | 'link' | null>(null)
  const top = useRef<HTMLElement>(null), ask = useRef<HTMLElement>(null)
  useEffect(() => {
    let live = true
    setFailed(false)
    const timer = setTimeout(() => api('site.estimate', { slug, input: d }).then(q => { if (live) setQuote(q) }, () => { if (live) { setQuote(null); setFailed(true) } }), 250)
    return () => { live = false; clearTimeout(timer) }
  }, [d]) // eslint-disable-line
  /** Another design in the studio: its undo history starts afresh. */
  const load = (input: Design, own = { id: '', key: '', name: '' }) => { setD(input); setMine(own); setRound(n => n + 1); top.current?.scrollIntoView({ behavior: 'smooth' }) }
  const keep = async (name: string) => {
    const { id, key } = await api('site.save', { slug, dealer: code, id: mine.id || undefined, key: mine.key, name, input: d })
    setMine({ id, key, name }); kept.add({ id, key, name, input: d })
    return { id, key }
  }
  const model = cat.models.find(m => m.id === d.modelId), cur = company.currency, blocked = !!quote?.problems.length
  const link = `site-${slug}-${code || 'direct'}-${mine.id}`
  const name = shop.dealer ? shop.dealer.name : company.name
  return <>
    <header className="shopbar"><a href={`#site-${slug}${code && `-${code}`}`}><b>{tx(name)}</b>{shop.dealer && <span>{t('وكيل معتمد عند', 'Dealer for')} {tx(company.name)}</span>}</a>
      <nav><button type="button" className="linky" onClick={() => document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth' })}>{t('تصاميم جاهزة', 'Ready designs')}</button><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></nav></header>
    <main>
      <section className="studio3" ref={top} aria-label={t('المصمم', 'Designer')}>
        <Designer key={round} cat={cat} value={d} onChange={setD} unit={company.unit} head={<header className="intro"><h1>{mine.name || tx(company.intro)}</h1></header>}
          foot={<div className="pricebar3"><div aria-live="polite">{failed ? <strong className="words">{t('ما قدرنا نحسب السعر', 'Could not work out the price')}</strong> : !quote ? <strong>…</strong> : quote.problems.length ? <strong className="words">{t('في شي لازم يتصلح بالتصميم', 'The design needs a fix')}</strong> : <Price shown={quote.shown} currency={cur} months />}
            {quote && !quote.problems.length && <small>{d.regionId ? t('مع التوصيل. السعر النهائي بالعرض.', 'Delivery included. Your quote has the final price.') : t('بلا توصيل. اختار منطقتك تحت.', 'Without delivery. Choose your area below.')}</small>}</div>
            <div className="row"><Button disabled={busy} onClick={() => setSharing('name')}>{t('احفظ وشارك', 'Save and share')}</Button><Button kind="main" onClick={() => ask.current?.scrollIntoView({ behavior: 'smooth' })}>{t('اطلب عرض سعر', 'Get a quote')}</Button></div></div>} />
      </section>
      {kept.list.length > 0 && <section className="band"><h2>{t('تصاميمي المحفوظة', 'My saved designs')}</h2><div className="shelf">{kept.list.map(k => cat.models.some(m => m.id === k.input.modelId) && <article key={k.id}><button type="button" onClick={() => load(k.input, k)}><HouseArt cat={cat} d={k.input} /><b>{k.name || tx(cat.models.find(m => m.id === k.input.modelId)?.name)}</b></button><Button small kind="quiet" onClick={() => kept.drop(k.id)}>{t('شيله من القائمة', 'Take off this list')}</Button></article>)}</div></section>}
      {shop.plans.length > 0 && <section className="band tinted" id="plans"><h2>{t('ابدأ من تصميم جاهز', 'Start from a ready design')}</h2><div className="shelf">{shop.plans.map(p => <article key={p.id}><button type="button" onClick={() => load({ ...p.input, regionId: d.regionId })}><HouseArt cat={cat} d={p.input} /><b>{tx(p.name)}</b><span>{tx(p.about)}</span><em><Price shown={p.shown} currency={cur} /></em></button></article>)}</div></section>}
      <section className="band" ref={ask}><div className="booking"><div className="wantcard"><h2>{t('طلبك', 'Your request')}</h2><HouseArt cat={cat} d={d} /><h3>{mine.name || tx(model?.name)}</h3>
        {quote && <dl className="facts">{quote.specs.map((s, i) => <div key={i} className="contents"><dt>{tx(s.label)}</dt><dd>{tx(s.value)}</dd></div>)}</dl>}
        {quote && !blocked && <p className="wantprice"><Price shown={quote.shown} currency={cur} months /></p>}
        {quote?.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>)}
        <RegionField regions={regions} value={d.regionId} onChange={regionId => setD({ ...d, regionId })} /></div>
        {blocked ? <div className="notice"><p>{t('صلّح التصميم فوق وبيفتح نموذج الطلب هون.', 'Fix the design above and the request form opens here.')}</p><Button onClick={() => top.current?.scrollIntoView({ behavior: 'smooth' })}>{t('ارجع للتصميم', 'Back to the design')}</Button></div>
          : <Booking slug={slug} shop={company} lines={[{ room: mine.name, qty: 1, input: d }]} onDone={() => {}} send={async r => {
            // The design is saved with the request, so the shop and the visitor look at the same one.
            const design = await keep(mine.name)
            await api('site.request', { slug, dealer: code, ...r, design, title: mine.name, qty: 1, input: d })
          }} />}</div></section>
    </main>
    <footer className="shopfoot"><b>{tx(name)}</b><span>{tx(shop.dealer?.address ?? company.address)}</span><span dir="ltr">{shop.dealer?.phone ?? company.phone}</span><span dir="ltr">{company.email}</span></footer>
    {sharing && <Modal title={t('احفظ تصميمك', 'Save your design')} onClose={() => setSharing(null)}>{sharing === 'name'
      ? <form onSubmit={e => { e.preventDefault(); void act(async () => { await keep(mine.name); setSharing('link') }) }}><TextField label={t('سمّي التصميم', 'Name it')} placeholder={t('مثلاً: بيت الضيعة', 'For example: the village house')} value={mine.name} maxLength={80} autoFocus onChange={name => setMine({ ...mine, name })} /><footer className="row end"><Button type="submit" kind="main" disabled={busy}>{t('احفظ', 'Save')}</Button></footer></form>
      : <><p>{t('انحفظ. اللي معه الرابط بيشوف التصميم، وأي تغيير منه بيصير نسخة إله.', 'Saved. Anyone with the link can see it, and what they change becomes their own copy.')}</p>
        {installed ? <div className="row"><input readOnly dir="ltr" aria-label={t('رابط التصميم', 'Design link')} value={linkTo(link)} onFocus={e => e.target.select()} /><Button kind="main" onClick={() => navigator.clipboard.writeText(linkTo(link)).then(() => toast(t('انتسخ الرابط', 'Link copied')), () => toast(linkTo(link)))}>{t('انسخ الرابط', 'Copy link')}</Button></div>
          : <p className="muted">{t('بالنسخة التجريبية التصميم محفوظ بمتصفحك بس، وبتلاقيه تحت «تصاميمي المحفوظة».', 'In this demo the design stays in your browser. Find it under “My saved designs”.')}</p>}
        <footer className="row end"><Button onClick={() => setSharing(null)}>{t('كمّل التصميم', 'Keep designing')}</Button></footer></>}</Modal>}
  </>
}

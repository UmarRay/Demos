import { randomId, type Out } from '@sys/core'
import { Badge, Booking, Button, Icon, Loaded, Modal, TextField, useAction, useApi, useApp, useLoad, useRoute } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { CameraMethods } from '../system'
import { SYSTEMS, type Catalog, type Product } from '../system/catalog'
import { autoCable, blindSpots, newDevice } from '../system/plan'
import type { Design, Device, Floor, Point } from '../system/survey'
import { TEMPLATES, suggest } from '../system/templates'
import { CommentList } from './collab'
import { useCatalog } from './data'
import { GlyphIcon, SYSTEM } from './glyphs'
import { Installing } from './install'
import { LevelKey, PlanCanvas, PlanViewer, SHOW, type Target } from './plan'

type Shop = Out<CameraMethods['site.company']>
export function Site({ slug }: { slug: string }) {
  const [, , view, token] = useRoute()
  return view === 'plan' && token ? <GuestPlan key={token} slug={slug} token={token} /> : <Front slug={slug} />
}
function Bar({ slug, name, children }: { slug: string; name: string; children?: React.ReactNode }) {
  const { lang, setLang } = useApp()
  return <header className="shopbar noprint"><a href={`#site-${slug}`}><b>{name}</b></a><div className="row">{children}<button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></div></header>
}
function Front({ slug }: { slug: string }) {
  const api = useApi<CameraMethods>()
  const shop = useLoad(() => api('site.company', { slug }), [slug])
  const cat = useCatalog(slug)
  return <div className="public"><Loaded from={shop}>{s => <Loaded from={cat}>{c => <Shopfront slug={slug} shop={s} cat={c} />}</Loaded>}</Loaded></div>
}

const SIZES = [{ k: 0.7, ar: 'صغير', en: 'Small' }, { k: 1, ar: 'وسط', en: 'Medium' }, { k: 1.4, ar: 'كبير', en: 'Large' }]
interface Choice { place: string; scale: number; cameras: boolean; doors: boolean; alarm: boolean }
function Shopfront({ slug, shop, cat }: { slug: string; shop: Shop; cat: Catalog }) {
  const { t, tx, lang, money } = useApp()
  const api = useApi<CameraMethods>()
  const [c, setC] = useState<Choice>({ place: 'shop', scale: 1, cameras: true, doors: false, alarm: false })
  const make = (x: Choice) => suggest(x.place, x.scale, cat, x, lang, randomId)
  const [design, setDesign] = useState<Design>(() => make(c))
  const [sel, setSel] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [blind, setBlind] = useState(false)
  const [est, setEst] = useState<Out<CameraMethods['site.estimate']> | null>(null)
  const [ask, setAsk] = useState<Choice | null>(null)
  const changed = useRef(false)
  const drag = useRef<{ target: Target; from: Point; x: number; y: number } | null>(null)
  const book = useRef<HTMLElement>(null)
  const f = design.floors[0]
  useEffect(() => { if (!changed.current) setDesign(make(c)) }, [lang]) // eslint-disable-line
  useEffect(() => {
    let live = true
    const timer = setTimeout(() => api('site.estimate', { slug, design }).then(r => { if (live) setEst(r) }, () => { if (live) setEst(null) }), 250)
    return () => { live = false; clearTimeout(timer) }
  }, [design]) // eslint-disable-line
  const setFloor = (g: (f: Floor) => Floor) => { changed.current = true; setDesign(d => { const next = { ...g(d.floors[0]), cables: [] }; return { ...d, floors: [{ ...next, cables: autoCable(next, cat, randomId) }] } }) }
  const setDevice = (id: string, p: Partial<Device>) => setFloor(x => ({ ...x, devices: x.devices.map(d => (d.id === id ? { ...d, ...p } : d)) }))
  const pick = (next: Choice) => { if (changed.current) { setAsk(next); return } setC(next); setDesign(make(next)); setSel(null) }
  const product = (id: string) => cat.products.find(p => p.id === id)
  const swap = (d: Device, p: Product) => setDevice(d.id, { productId: p.id, fov: p.cover ? Math.min(p.cover.fovMax, Math.max(p.cover.fovMin, d.fov || p.cover.fovMax)) : 0, goal: d.goal && p.cover?.px ? { ...d.goal, distance: Math.min(d.goal.distance, p.cover.range) } : null, accessories: Object.fromEntries(p.accessories.filter(a => a.standard).map(a => [a.productId, 1])) })
  const chosen = f.devices.find(d => d.id === sel), kind = chosen && product(chosen.productId)
  const sold = cat.products.filter(p => p.active && p.isPublic && p.kind !== 'accessory' && p.kind !== 'drive')
  const seen = f.devices.some(d => product(d.productId)?.cover?.px) ? blindSpots(f, cat).seenPct : null
  const count = (test: (p: Product) => boolean) => f.devices.filter(d => { const p = product(d.productId); return p && test(p) }).length
  const move = (p: Point) => {
    const g = drag.current
    if (!g) return
    if (g.target.kind === 'turn') { const d = f.devices.find(x => x.id === g.target.id)!; setDevice(d.id, { angle: (Math.round((Math.atan2(p.y - d.y, p.x - d.x) * 180) / Math.PI) + 360) % 360 }) }
    else if (Math.hypot(p.x - g.from.x, p.y - g.from.y) > f.w / 200) setDevice(g.target.id, { x: Math.round(Math.min(f.w, Math.max(0, g.x + p.x - g.from.x))), y: Math.round(Math.min(f.h, Math.max(0, g.y + p.y - g.from.y))) })
  }
  const place = TEMPLATES.find(x => x.id === c.place)!
  return <><Bar slug={slug} name={tx(shop.name)}><a className="btn" href={`#site-${slug}`} onClick={e => { e.preventDefault(); book.current?.scrollIntoView({ behavior: 'smooth' }) }}>{t('احجز معاينة', 'Book a survey')}</a></Bar>
    <main><section className="planner"><div className="pitch"><h1>{t('شوف شو بتغطي الكاميرات قبل ما تشتري', 'See what the cameras cover before you buy')}</h1><p>{tx(shop.intro)}</p></div>
      <form className="choices" onSubmit={e => e.preventDefault()}>
        <fieldset><legend>{t('شو المكان؟', 'What kind of place?')}</legend><div className="chips">{TEMPLATES.map(x => <button key={x.id} type="button" aria-pressed={c.place === x.id} onClick={() => pick({ ...c, place: x.id })}>{tx(x.name)}</button>)}</div></fieldset>
        <fieldset><legend>{t('قديش كبير؟', 'How large?')}</legend><div className="chips">{SIZES.map(s => <button key={s.k} type="button" aria-pressed={c.scale === s.k} onClick={() => pick({ ...c, scale: s.k })}>{tx(s)}</button>)}</div></fieldset>
        <fieldset><legend>{t('شو لازمك؟', 'What do you need?')}</legend><div className="chips">{([['cameras', t('كاميرات', 'Cameras')], ['doors', t('فتح أبواب بالبطاقة', 'Card entry')], ['alarm', t('إنذار سرقة', 'Burglar alarm')]] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={c[k]} onClick={() => pick({ ...c, [k]: !c[k] })}>{label}</button>)}</div></fieldset></form>
      <div className="stage"><PlanCanvas mode="arrange" floor={f} cat={cat} show={{ ...SHOW, cables: false, blind }} selected={sel ? { kind: 'device', id: sel } : null} label={`${t('مخطط', 'Plan of')} ${tx(place.name)}`} onUp={() => { drag.current = null }} onMove={move}
        onDown={(p, target) => { if (target?.kind === 'device' || target?.kind === 'turn') { const d = f.devices.find(x => x.id === target.id)!; drag.current = { target, from: p, x: d.x, y: d.y }; setSel(d.id) } else setSel(null) }} />
        {seen !== null && <LevelKey levels={cat.setup.levels} />}</div>
      <aside className="offer">
        <div className="range" aria-live="polite">{est?.low != null && est.high != null && est.high > 0 ? <><span>{t('الكلفة المتوقعة مع التركيب', 'Expected cost, installed')}</span><strong dir="ltr">{money(est.low, shop.currency)} – {money(est.high, shop.currency)}</strong></> : <strong>{f.devices.length ? t('السعر بعد المعاينة', 'Priced after the survey') : t('اختار شو لازمك', 'Choose what you need')}</strong>}
          <small>{t('تقدير أولي قبل الضريبة. السعر الأكيد بعد معاينة الموقع.', 'A first estimate before tax. The firm price follows a site survey.')}</small></div>
        {seen !== null && <div className="seen"><div><b>{seen}%</b> {t('من المكان ظاهر بالكاميرات', 'of the site is on camera')}</div><button type="button" className="btn small" aria-pressed={blind} onClick={() => setBlind(!blind)}>{blind ? t('خبّي النقاط العميا', 'Hide blind spots') : t('ورجيني النقاط العميا', 'Show blind spots')}</button></div>}
        {chosen && kind ? <div className="chosen"><div className="row between"><h2><GlyphIcon glyph={kind.glyph} system={kind.system} /> {chosen.label}</h2><Button small kind="danger" onClick={() => { setFloor(x => ({ ...x, devices: x.devices.filter(d => d.id !== chosen.id) })); setSel(null) }}>{t('شيله', 'Remove')}</Button></div>
          <ul className="swap">{sold.filter(p => p.system === kind.system && p.kind === kind.kind && !!p.cover?.px === !!kind.cover?.px && !!p.recorder === !!kind.recorder).map(p => <li key={p.id}><button type="button" aria-pressed={p.id === kind.id} onClick={() => swap(chosen, p)}><b>{tx(p.name)}</b><small>{tx(p.about)}</small>{p.price > 0 && <span>{money(p.price, shop.currency)}</span>}</button></li>)}</ul></div>
          : <p className="hint">{t('اسحب أي كاميرا لتنقلها، ولفّها من الدايرة البرتقالية. اضغطها لتبدّلها.', 'Drag a camera to move it and turn it with the orange handle. Tap it to swap it.')}</p>}
        {est && est.findings.length > 0 && <details className="tips"><summary>{t(`${est.findings.length} ملاحظات على هالتوزيع`, `${est.findings.length} notes on this layout`)}</summary><ul>{est.findings.map((x, i) => <li key={i}>{tx(x.text)}</li>)}</ul></details>}
        <div className="row"><Button disabled={f.devices.length >= 40} onClick={() => setAdding(true)}><Icon name="plus" />{t('ضيف جهاز', 'Add a device')}</Button><Button kind="main" onClick={() => book.current?.scrollIntoView({ behavior: 'smooth' })}>{t('ابعتلنا هالمخطط', 'Send us this plan')}</Button></div></aside></section>
      <section className="band"><h2>{t('شو منركّب', 'What we install')}</h2><div className="offers">{SYSTEMS.filter(s => sold.some(p => p.system === s && p.kind !== 'node')).map(s => { const list = sold.filter(p => p.system === s && p.kind !== 'node'); return <article key={s}><h3><GlyphIcon glyph={list[0].glyph} system={s} /> {tx(SYSTEM[s].name)}</h3><ul>{list.slice(0, 5).map(p => <li key={p.id}><span>{tx(p.name)}</span>{p.price > 0 && <b>{money(p.price, shop.currency)}</b>}</li>)}</ul></article> })}</div></section>
      {cat.care.length > 0 && <section className="band"><h2>{t('بعد التركيب', 'After installation')}</h2><div className="offers">{cat.care.map(x => <article key={x.id}><h3>{tx(x.name)}</h3><p>{tx(x.about)}</p>{x.perMonth > 0 && <b>{money(x.perMonth, shop.currency)} / {t('شهر', 'month')}</b>}</article>)}</div></section>}
      <section className="band tinted" ref={book}><div className="booking"><div><h2>{t('طلبك', 'Your request')}</h2><p>{t(`مخطط ${place.name.ar} مع ${f.devices.length} جهاز، بيوصلنا متل ما رتبته ومنجي وعنا فكرة واضحة.`, `Your ${place.name.en.toLowerCase()} plan with ${f.devices.length} devices reaches us exactly as you arranged it.`)}</p>
        <ul className="sums"><li>{t('كاميرات', 'Cameras')} <b>{count(p => !!p.cover?.px)}</b></li><li>{t('أبواب', 'Doors')} <b>{count(p => p.system === 'access' && p.kind !== 'node')}</b></li><li>{t('حساسات إنذار', 'Alarm sensors')} <b>{count(p => p.system === 'intrusion' && p.kind !== 'node')}</b></li></ul></div>
        <Booking slug={slug} shop={shop} lines={f.devices.length ? [{ room: tx(place.name), qty: 1, input: design }] : []} onDone={() => {}} /></div></section></main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer>
    {adding && <Modal title={t('ضيف جهاز', 'Add a device')} onClose={() => setAdding(false)}><ul className="palette">{sold.map(p => <li key={p.id}><button type="button" onClick={() => { const d = newDevice(design, p, { x: f.w / 2, y: f.h / 2 }, randomId()); setFloor(x => ({ ...x, devices: [...x.devices, d] })); setSel(d.id); setAdding(false) }}><GlyphIcon glyph={p.glyph} system={p.system} /><span><b>{tx(p.name)}</b><small>{tx(p.about)}</small></span></button></li>)}</ul></Modal>}
    {ask && <Modal title={t('نبلّش من جديد؟', 'Start over?')} onClose={() => setAsk(null)}><p>{t('هالتغيير بيرسم مخطط جديد وبتروح الأماكن اللي رتبتها.', 'This draws a new plan, and the places you arranged are lost.')}</p><footer className="row end"><Button onClick={() => setAsk(null)}>{t('خلّي مخططي', 'Keep my plan')}</Button><Button kind="main" onClick={() => { changed.current = false; setC(ask); setDesign(make(ask)); setSel(null); setAsk(null) }}>{t('ارسم من جديد', 'Draw a new one')}</Button></footer></Modal>}</>
}

/** The plan behind a guest link: to look at, to comment on, or to record installation work. */
function GuestPlan({ slug, token }: { slug: string; token: string }) {
  const { t, tx, date } = useApp()
  const api = useApi<CameraMethods>()
  const data = useLoad(() => api('site.plan', { token }), [token])
  const { busy, act } = useAction()
  const [pinning, setPinning] = useState(false)
  const [note, setNote] = useState<{ floorId: string; x: number; y: number; text: string } | null>(null)
  const [read, setRead] = useState<string | null>(null)
  return <div className="public"><Loaded from={data}>{d => <><Bar slug={slug} name={tx(d.company.name)} /><main className="page guest"><header className="pagehead"><div><h1>{d.name}</h1><p>{[d.number, d.address].filter(Boolean).join(' · ')}</p></div><Badge tone="info">{t(`رابط خاص بـ ${d.guest} لغاية ${date(d.expires)}`, `Private link for ${d.guest} until ${date(d.expires)}`)}</Badge></header>
    {d.mode === 'work' ? <Installing floors={d.floors} images={d.images} cat={d.catalog} installs={d.installs} busy={busy} save={r => act(async () => { await api('site.planInstall', { token, ...r }); await data.reload() }, t('انحفظ', 'Saved'))} />
      : <section className="panel">{d.mode === 'comment' && <div className="row between"><p className="hint">{pinning ? t('اضغط المكان اللي بدك تعلّق عليه.', 'Tap the spot your note is about.') : t('عندك تعديل؟ حط ملاحظة عالمكان نفسه.', 'Want a change? Pin a note on the exact spot.')}</p><Button kind={pinning ? 'plain' : 'main'} onClick={() => setPinning(!pinning)}>{pinning ? t('إلغاء', 'Cancel') : t('حط ملاحظة', 'Pin a note')}</Button></div>}
        <PlanViewer floors={d.floors} images={d.images} cat={d.catalog} comments={d.comments} cursor={pinning ? 'crosshair' : undefined} selected={read ? { kind: 'comment', id: read } : null} onPick={x => setRead(x?.kind === 'comment' ? x.id : null)} onSpot={pinning ? (at, f) => { const inside = at.x >= 0 && at.y >= 0 && at.x <= f.w && at.y <= f.h; if (inside) { setPinning(false); setNote({ floorId: f.id, x: Math.round(at.x), y: Math.round(at.y), text: '' }) } } : undefined} />
        {read && <p className="notice">{d.comments.find(c => c.id === read)?.text}</p>}</section>}
    {d.mode !== 'view' && <section className="panel"><h2>{t('الملاحظات', 'Notes')}</h2><CommentList list={d.comments} floors={d.floors} /></section>}
    <p className="muted">{tx(d.company.name)} · <span dir="ltr">{d.company.phone}</span></p></main>
    {note && <Modal title={t('ملاحظتك', 'Your note')} onClose={() => setNote(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('site.planComment', { token, ...note }); setNote(null); await data.reload() }, t('وصلت ملاحظتك', 'Your note was sent')) }}><TextField label={t('شو بدك تقول؟', 'What would you like to say?')} value={note.text} onChange={text => setNote({ ...note, text })} required maxLength={1000} autoFocus /><footer className="row end"><Button onClick={() => setNote(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy || !note.text.trim()}>{t('ابعت', 'Send')}</Button></footer></form></Modal>}</>}</Loaded></div>
}
/** On the customer's quote: the plan exactly as it was when that version was prepared. */
export function QuotePlan({ token }: { token: string }) {
  const { t } = useApp()
  const api = useApi<CameraMethods>()
  const { data } = useLoad(() => api('site.quotePlan', { token }), [token])
  return data ? <section><h2>{t('مخطط موقعك', 'Your site plan')}</h2><p className="muted">{t('الأزرق الأغمق يعني صورة أوضح. المس أي طبقة فوق لتخبيها أو تظهرها.', 'Darker blue means a sharper picture. Use the buttons to show or hide each layer.')}</p><PlanViewer floors={data.floors} images={data.images} cat={data.catalog} /></section> : null
}

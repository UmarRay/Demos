import type { Out } from '@sys/core'
import { Booking, Loaded, useApi, useApp, useLoad } from '@sys/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { SmartMethods } from '../system'
import { ROOMS, type Effect } from '../system/catalog'
import { DeviceArt, HouseArt } from './art'
import { usePublicCatalog, type PublicCatalog } from './line'

type Shop = Out<SmartMethods['site.company']>
/** The booking form accepts this many lines. */
const MOST = 30
export function Site({ slug }: { slug: string }) {
  const api = useApi<SmartMethods>()
  const shop = useLoad(() => api('site.company', { slug }), [slug])
  const cat = usePublicCatalog(slug)
  return <div className="public"><Loaded from={shop}>{s => <Loaded from={cat}>{c => <Shopfront slug={slug} shop={s} cat={c} />}</Loaded>}</Loaded></div>
}
function Shopfront({ slug, shop, cat }: { slug: string; shop: Shop; cat: PublicCatalog }) {
  const { t, tx, lang, setLang, money, toast } = useApp()
  const api = useApi<SmartMethods>()
  const cur = shop.currency
  const fits = (room: string) => cat.bundles.filter(b => b.rooms.includes(room))
  const [scene, setScene] = useState<'home' | 'office'>('home')
  const [room, setRoom] = useState('living')
  const [picks, setPicks] = useState<Record<string, string[]>>(() => ({ living: fits('living').filter(b => b.effect === 'light' || b.effect === 'screen').map(b => b.id), kitchen: fits('kitchen').filter(b => b.effect === 'light').map(b => b.id) }))
  const [total, setTotal] = useState<number | null | undefined>()
  const book = useRef<HTMLElement>(null)
  const rooms = ROOMS.filter(r => r.scene === scene)
  const lines = rooms.flatMap(r => (picks[r.id] ?? []).flatMap(id => { const b = cat.bundles.find(x => x.id === id); return b ? [{ r, b }] : [] }))
  const on = useMemo(() => Object.fromEntries(ROOMS.map(r => [r.id, new Set((picks[r.id] ?? []).map(id => cat.bundles.find(b => b.id === id)?.effect ?? 'none'))])) as Record<string, Set<Effect>>, [picks, cat])
  const key = lines.map(l => l.b.id).join()
  useEffect(() => {
    let live = true
    api('site.estimate', { slug, picks: lines.map(l => ({ input: { type: 'bundle', bundleId: l.b.id }, qty: 1 })) }).then(x => { if (live) setTotal(x.total) }, () => { if (live) setTotal(null) })
    return () => { live = false }
  }, [key]) // eslint-disable-line
  const toggle = (id: string) => {
    const now = picks[room] ?? []
    if (!now.includes(id) && lines.length >= MOST) return toast(t('طلبك صار كبير، ابعته ومنكمّل سوا بالزيارة.', 'That is a big list. Send it and we will finish it together on the visit.'))
    setPicks({ ...picks, [room]: now.includes(id) ? now.filter(x => x !== id) : [...now, id] })
  }
  const switchScene = (s: 'home' | 'office') => { setScene(s); setRoom(s === 'home' ? 'living' : 'meeting') }
  const sel = ROOMS.find(r => r.id === room)!
  const color = (id: string) => cat.trades.find(x => x.id === id)?.color ?? '#1c7c7a'
  return <>
    <header className="shopbar"><a href={`#site-${slug}`}><b>{tx(shop.name)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
    <main>
      <section className="homehero"><div className="intro"><h1>{scene === 'home' ? t('ضوّي بيتك، غرفة غرفة', 'Light up your home, room by room') : t('جهّز مكتبك، غرفة غرفة', 'Equip your office, room by room')}</h1><p>{tx(shop.intro)}</p>
        <div className="chips" role="group" aria-label={t('نوع المكان', 'Kind of place')}><button type="button" aria-pressed={scene === 'home'} onClick={() => switchScene('home')}>{t('بيت', 'Home')}</button><button type="button" aria-pressed={scene === 'office'} onClick={() => switchScene('office')}>{t('مكتب', 'Office')}</button></div></div>
        <div className="planner"><HouseArt rooms={rooms} on={on} selected={room} onPick={setRoom} name={r => tx(r.name)} />
          <div className="roompanel"><div className="chips roomchips" role="group" aria-label={t('الغرف', 'Rooms')}>{rooms.map(r => <button key={r.id} type="button" aria-pressed={r.id === room} onClick={() => setRoom(r.id)}>{tx(r.name)}{(picks[r.id]?.length ?? 0) > 0 && ` · ${picks[r.id].length}`}</button>)}</div>
            <h2>{t(`شو بدك بـ${tx(sel.name)}؟`, `${tx(sel.name)}: what would you like?`)}</h2>
            <div className="toggles">{fits(room).map(b => { const active = (picks[room] ?? []).includes(b.id); return <button key={b.id} type="button" role="switch" aria-checked={active} onClick={() => toggle(b.id)}><DeviceArt look={b.look} color={color(b.tradeId)} /><span><b>{tx(b.name)}</b><small>{tx(b.about)}</small></span>{b.price !== null && <em>{money(b.price, cur)}</em>}<i className="knob" /></button> })}{!fits(room).length && <p>{t('هالغرفة منحكي فيها بالزيارة.', 'We will plan this room on the visit.')}</p>}</div>
          </div>
          <div className="pricebar"><div aria-live="polite"><strong>{total === undefined ? '…' : total === null ? t('السعر بعد الزيارة', 'Priced after a visit') : money(total, cur)}</strong><small>{t('أجهزة وتركيب وبرمجة. سعر تقديري، والنهائي بعد المعاينة.', 'Equipment, installation and programming. An estimate until we survey.')}</small></div><button type="button" className="btn main" onClick={() => book.current?.scrollIntoView({ behavior: 'smooth' })}>{t('احجز معاينة', 'Book a survey')}</button></div></div></section>
      {cat.plans.length > 0 && <section className="band"><h2>{t('منضل معك بعد التركيب', 'We stay with you after installation')}</h2><div className="plans">{cat.plans.map(p => <article key={p.id}><h3>{tx(p.name)}</h3><p>{tx(p.about)}</p>{p.monthly !== null && <p className="cost"><strong>{money(p.monthly, cur)}</strong> {t('بالشهر', 'a month')}</p>}<ul><li>{t(p.visitsPerYear === 1 ? 'زيارة دورية وحدة بالسنة' : `${p.visitsPerYear} زيارات دورية بالسنة`, `${p.visitsPerYear} check-up ${p.visitsPerYear === 1 ? 'visit' : 'visits'} a year`)}</li><li>{t(`الرد خلال ${p.replyHours} ساعة`, `A reply within ${p.replyHours} hours`)}</li></ul></article>)}</div></section>}
      <section className="band tinted" ref={book}><div className="booking"><div><h2>{t('طلبك', 'Your request')}</h2>{lines.length ? <ul className="wanted">{lines.map(({ r, b }) => <li key={r.id + b.id}><DeviceArt look={b.look} color={color(b.tradeId)} /><div><b>{tx(b.name)}</b><small>{tx(r.name)}</small></div>{b.price !== null && <strong>{money(b.price, cur)}</strong>}<button type="button" className="iconbtn" aria-label={`${t('شيل', 'Remove')} ${tx(b.name)}، ${tx(r.name)}`} onClick={() => setPicks({ ...picks, [r.id]: picks[r.id].filter(x => x !== b.id) })}>×</button></li>)}</ul> : <p>{t('اختار من البيت فوق، أو احجز زيارة ومنخطط سوا.', 'Switch things on in the house above, or book a visit and we will plan together.')}</p>}
        {!!total && <p className="sum">{t('المجموع التقديري', 'Estimated total')} <strong>{money(total, cur)}</strong></p>}</div>
        <Booking slug={slug} shop={shop} lines={lines.map(({ r, b }) => ({ room: tx(r.name), qty: 1, input: { type: 'bundle', bundleId: b.id } }))} onDone={() => setPicks({})} /></div></section>
    </main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer></>
}

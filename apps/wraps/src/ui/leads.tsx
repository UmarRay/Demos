import { addDays, dayOf, type Out } from '@sys/core'
import { Badge, Bars, Button, CopyLink, Empty, Loaded, Modal, Page, Pick, QUOTE, STAGE, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { WrapMethods } from '../system'
import { SERVICE } from '../system/engine'
import { CarArt } from './art'
import { download, toCsv } from './files'
import { lookOf, useCatalog, usePhoto } from './line'

type Lead = Out<WrapMethods['leads.list']>[number]
function Picture({ lead }: { lead: Lead }) {
  const { t } = useApp()
  const cat = useCatalog(), photo = usePhoto(lead.photoId)
  return photo ? <img src={photo} alt={t('سيارة الزبون مع التصميم', 'The customer’s car with the design')} /> : cat.data ? <CarArt scene look={lookOf(cat.data, lead.cars)} /> : null
}

export function LeadsPage() {
  const { t, tx, money, date, has, me, lang, installed, toast } = useApp()
  const api = useApi<WrapMethods>()
  const list = useLoad(() => api('leads.list', {}), [])
  const [days, setDays] = useState('30')
  const stats = useLoad(() => has('reports') ? api('studio.stats', { from: dayOf(addDays(new Date(), -Number(days))), to: dayOf(new Date()) }) : Promise.resolve(null), [days])
  const { busy, act } = useAction()
  const [find, setFind] = useState('')
  const [csv, setCsv] = useState<string | null>(null)
  const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–')
  const shown = (all: Lead[]) => all.filter(l => `${l.name} ${l.phone} ${l.titles.map(x => `${x.car} ${x.carEn} ${x.color.ar} ${x.color.en}`).join(' ')}`.toLowerCase().includes(find.trim().toLowerCase()))
  const makeCsv = (all: Lead[]) => toCsv([[t('التاريخ', 'Date'), t('الاسم', 'Name'), t('الهاتف', 'Phone'), t('الإيميل', 'Email'), t('السيارة', 'Car'), t('الطلب', 'Request'), t('المجموع', 'Total'), t('العملة', 'Currency'), t('الفرع', 'Branch'), t('المرحلة', 'Stage'), t('ملاحظة', 'Note')],
    ...all.map(l => [dayOf(new Date(l.createdAt)), l.name, l.phone, l.email, lang === 'ar' ? l.titles[0]?.car : l.titles[0]?.carEn, l.titles.map(x => `${tx(SERVICE[x.service])}: ${tx(x.film)} ${tx(x.color)}`).join(' / '), (l.total / 10 ** (new Intl.NumberFormat('en', { style: 'currency', currency: l.currency }).resolvedOptions().maximumFractionDigits ?? 2)), l.currency, tx(l.branch ?? undefined), tx(STAGE[l.stage][0]), l.note])])
  return <Page title={t('طلبات المعاينة', 'Studio requests')} sub={t('كل تصميم بينحفظ من الموقع بيوصل لهون مع زبون وعرض مسودة.', 'Every design saved on the site arrives here with a customer and a draft quote.')} actions={<Button disabled={!list.data?.length} onClick={() => { const text = makeCsv(shown(list.data!)); installed ? download(`requests-${dayOf(new Date())}.csv`, text) : setCsv(text) }}>{t('تصدير CSV', 'Export CSV')}</Button>}>
    {has('reports') && <Loaded from={stats}>{s => s && <><div className="row between"><h2>{t('أرقام الموقع', 'Site numbers')}</h2><Pick label={t('الفترة', 'Period')} value={days} onChange={setDays} items={[{ id: '7', label: t('آخر أسبوع', 'Last 7 days') }, { id: '30', label: t('آخر 30 يوم', 'Last 30 days') }, { id: '90', label: t('آخر 90 يوم', 'Last 90 days') }]} /></div>
      <div className="kpis"><div><strong>{s.views}</strong><span>{t('زيارة للاستوديو', 'Studio visits')}</span></div><div><strong>{s.previews}</strong><span>{t('جرّبوا تصميم', 'Tried a design')} ({share(s.previews, s.views)})</span></div><div><strong>{s.leads}</strong><span>{t('بعتوا طلب', 'Sent a request')} ({share(s.leads, s.previews)})</span></div></div>
      {s.styles.length > 0 && <section className="panel"><h2>{t('الألوان الأكتر طلب', 'Most requested colours')}</h2><Bars rows={s.styles.map(x => ({ label: tx(x.color), value: x.n, text: String(x.n) }))} /></section>}</>}</Loaded>}
    <div className="filters"><input type="search" id="lead-find" aria-label={t('بحث', 'Search')} placeholder={t('دوّر بالاسم أو السيارة أو اللون', 'Search name, car or colour')} value={find} onChange={e => setFind(e.target.value)} /></div>
    <Loaded from={list}>{all => shown(all).length ? <div className="leads">{shown(all).map(l => <article key={l.id}><Picture lead={l} /><div>
      <h3><a href={`#app-customer-${l.customerId}`}>{l.name}</a> <Badge tone={STAGE[l.stage][1]}>{tx(STAGE[l.stage][0])}</Badge></h3>
      <p>{lang === 'ar' ? l.titles[0]?.car : l.titles[0]?.carEn}</p><ul>{l.titles.map((x, n) => <li key={n}>{tx(SERVICE[x.service])}: {tx(x.film)}{t('، ', ', ')}{tx(x.color)}</li>)}</ul>
      <small>{[date(l.createdAt), tx(l.branch ?? undefined)].filter(Boolean).join(' · ')}</small>{l.note && <p><i>{l.note}</i></p>}
      <div className="row">{l.quoteId && <Button small kind="main" onClick={() => go(`app-quote-${l.quoteId}`)}>{t('افتح العرض', 'Open quote')} {money(l.total, l.currency)}</Button>}{l.state && l.state !== 'draft' && <Badge tone={QUOTE[l.state][1]}>{tx(QUOTE[l.state][0])}</Badge>}
        {installed ? <CopyLink hash={`site-${me.company!.slug}-look-${l.id}`} label={t('رابط التصميم', 'Design link')} /> : <Button small onClick={() => go(`site-${me.company!.slug}-look-${l.id}`)}>{t('صفحة التصميم', 'Design page')}</Button>}
        {l.photoId && <Button small kind="danger" disabled={busy} onClick={() => act(async () => { await api('photos.remove', { leadId: l.id }); await list.reload() }, t('انمحت الصورة', 'Picture deleted'))}>{t('امحي الصورة', 'Delete picture')}</Button>}</div></div></article>)}</div> : <Empty>{t('ما في طلبات بهالبحث', 'No requests match')}</Empty>}</Loaded>
    {csv !== null && <Modal wide title={t('ملف CSV', 'CSV file')} onClose={() => setCsv(null)}><p className="muted">{t('التنزيل بيشتغل بالنسخة المركّبة. هون بتقدر تنسخ النص وتلصقه بملف.', 'Downloads work in the installed version. Here you can copy the text into a file.')}</p><textarea readOnly rows={10} dir="auto" value={csv.slice(1)} aria-label="CSV" /><footer className="row end"><Button kind="main" onClick={() => navigator.clipboard.writeText(csv).then(() => toast(t('انتسخ', 'Copied')), () => toast(t('ما قدرنا ننسخ', 'Could not copy'), true))}>{t('انسخ', 'Copy')}</Button></footer></Modal>}
  </Page>
}

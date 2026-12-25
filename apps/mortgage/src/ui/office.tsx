import { addDays, dayOf, type Settings } from '@sys/core'
import { Bars, Button, Check, Loaded, NumField, Page, Pick, Rows, TextField, TextPair, linkTo, useAction, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import { DemoMark, rateText, useMethods, whole } from './shared'
import { FILE } from './words'

export function Insights() {
  const { t, tx, lang } = useApp()
  const api = useMethods()
  const [days, setDays] = useState('180')
  const data = useLoad(() => api('insights.get', { from: dayOf(addDays(new Date(), -Number(days))), to: dayOf(new Date()) }), [days])
  const month = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { month: 'long', year: 'numeric' })
  return <Page title={t('التقارير', 'Reports')} actions={<Pick label={t('الفترة', 'Period')} value={days} onChange={setDays} items={[{ id: '30', label: t('آخر 30 يوم', 'Last 30 days') }, { id: '90', label: t('آخر 90 يوم', 'Last 90 days') }, { id: '180', label: t('آخر 6 شهور', 'Last 6 months') }, { id: '1095', label: t('آخر 3 سنين', 'Last 3 years') }]} />}>
    <Loaded from={data}>{d => { const money = (n: number) => whole(n, d.currency); return <>
      <div className="kpis"><div><strong>{money(d.volume)}</strong><span>{t(`قروض مختارة بـ ${d.files} ملف`, `Chosen loans in ${d.files} files`)}</span></div><div><strong>{money(d.funded)}</strong><span>{t('انصرف منها', 'Funded so far')}</span></div><div><strong>{d.winRate.toFixed(0)}%</strong><span>{t(`اختاروا ${d.chosen} من ${d.sent} مقارنة`, `${d.chosen} of ${d.sent} plans led to a choice`)}</span></div><div><strong>{rateText(d.averageRate)}</strong><span>{t('متوسط الفائدة', 'Average rate')}</span></div>{d.income !== null && <div><strong>{money(d.income)}</strong><span>{t('دخل الشركة المتوقع', 'Expected company income')}</span></div>}</div>
      {d.otherCurrency > 0 && <p className="notice">{t(`${d.otherCurrency} ملف بعملة تانية مو محسوبين بالمبالغ.`, `${d.otherCurrency} files in another currency are left out of the amounts.`)}</p>}
      <div className="split"><section className="panel"><h2>{t('القروض بالشهر', 'Loans by month')}</h2><Bars rows={d.months.map(m => ({ label: month.format(new Date(`${m.key}-15T12:00`)), value: m.total, text: money(m.total) }))} /></section>
        <section className="panel"><h2>{t('حسب المنتج', 'By product')}</h2><Bars rows={d.products.map(p => ({ label: tx(p.name), value: p.total, text: money(p.total) }))} /></section>
        <section className="panel"><h2>{t('وين صارت الملفات', 'Where files stand')}</h2><Bars rows={d.stages.map(s => ({ label: tx(FILE[s.key]), value: s.count, text: String(s.count) }))} /></section></div>
      <section className="panel"><h2>{t('شغل الفريق', 'Team activity')}</h2><Rows rows={d.officers} head={[t('المستشار', 'Officer'), t('مقارنات مبعوتة', 'Plans sent'), t('انفتحت', 'Opened'), t('اختاروا', 'Chosen'), t('خلصت مدتها', 'Expired'), t('مبلغ القروض', 'Loan volume')]} cells={o => [o.name || t('بلا مسؤول', 'Nobody'), o.sent, o.viewed, o.chosen, o.expired, money(o.volume)]} empty={<p className="muted">{t('ما في شغل بهالفترة', 'No activity in this period')}</p>} /></section>
      <DemoMark wide /></> }}</Loaded></Page>
}

export function SettingsPage() {
  const { t, lang, me, refresh, installed } = useApp()
  const api = useMethods()
  const { busy, act } = useAction()
  const [name, setName] = useState(me.company!.name)
  const [s, set] = useState<Settings>(me.company!.settings)
  const up = (p: Partial<Settings>) => set({ ...s, ...p })
  const label = new Intl.DisplayNames(lang === 'ar' ? 'ar' : 'en', { type: 'currency' }), day = new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { weekday: 'long' })
  return <Page title={t('الإعدادات', 'Settings')}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('settings.save', { name, settings: s }); await refresh() }, t('انحفظت الإعدادات', 'Settings saved')) }}>
    <section className="panel"><h2>{t('الشركة', 'Company')}</h2><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={name} onChange={setName} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" value={s.phone} onChange={phone => up({ phone })} /><TextField label={t('الإيميل', 'Email')} type="email" dir="ltr" value={s.email} onChange={email => up({ email })} /><TextPair label={t('العنوان', 'Address')} value={s.address} onChange={address => up({ address })} /><TextPair area label={t('جملة الترحيب بالموقع', 'Website welcome line')} value={s.intro} onChange={intro => up({ intro })} /></div></section>
    <section className="panel"><h2>{t('البلد والعملة', 'Country and currency')}</h2><p className="muted">{t('تغيير العملة ما بيحوّل الرسوم والحدود ولا المقارنات القديمة، راجعها بعده.', 'Changing the currency does not convert fees, limits or existing plans. Review them afterwards.')}</p><div className="grid2"><TextField label={t('البلد', 'Country')} value={s.country} onChange={country => up({ country })} /><Pick label={t('العملة', 'Currency')} value={s.currency} onChange={currency => up({ currency })} items={Intl.supportedValuesOf('currency').map(id => ({ id, label: `${id} · ${label.of(id)}` }))} /><NumField label={t('مدة صلاحية المقارنة', 'A plan is valid for')} suffix={t('يوم', 'days')} value={s.validDays} onChange={n => up({ validDays: Math.round(n) })} /></div></section>
    <section className="panel"><h2>{t('الموقع العام والمواعيد', 'Public site and meetings')}</h2><p><a href={`#site-${me.company!.slug}`}>{installed ? linkTo(`site-${me.company!.slug}`) : t('افتح الموقع العام', 'Open the public site')}</a></p><Check label={t('اعرض الفوائد والحاسبة للزوار', 'Show rates and the calculator to visitors')} value={s.publicPrices} onChange={publicPrices => up({ publicPrices })} />
      <div className="grid2"><NumField label={t('أول موعد الساعة', 'First meeting at')} value={s.openHour} onChange={n => up({ openHour: Math.round(n) })} /><NumField label={t('الإغلاق الساعة', 'Closing at')} value={s.closeHour} onChange={n => up({ closeHour: Math.round(n) })} /><NumField label={t('مدة الاستشارة', 'Consultation length')} suffix={t('دقيقة', 'min')} value={s.visitMins} onChange={n => up({ visitMins: Math.round(n) })} /></div>
      <fieldset><legend>{t('أيام العطلة', 'Days off')}</legend><div className="row">{[0, 1, 2, 3, 4, 5, 6].map(d => <Check key={d} label={day.format(new Date(2026, 1, 1 + d))} value={s.daysOff.includes(d)} onChange={on => up({ daysOff: on ? [...s.daysOff, d] : s.daysOff.filter(x => x !== d) })} />)}</div></fieldset></section>
    <div className="savebar"><Button type="submit" kind="main" disabled={busy}>{t('احفظ الإعدادات', 'Save settings')}</Button></div></form></Page>
}

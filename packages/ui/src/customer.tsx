import { ORDER_STAGES, computeTotals, type CoreMethods, type Out } from '@sys/core'
import { useState } from 'react'
import { Area, Badge, Button, Loaded, Signature, TextField, useAction, useApi, useApp, useLoad } from './kit'
import { ORDER } from './labels'
import { TotalsBox } from './sales'

type View = Out<CoreMethods['site.quote']>
export const totalsOf = (d: View, picked = d.picked) => computeTotals(d.lines.map(l => ({ ...l, unitCost: 0 })), d.discount, d.rules, picked)

/** The page behind the link a customer receives. */
export function CustomerQuote({ token }: { token: string }) {
  const { t, tx, ui, money, date, lang, setLang } = useApp()
  const api = useApi()
  const data = useLoad(() => api('site.quote', { token }), [token])
  const { busy, act } = useAction()
  const [picked, setPicked] = useState<string[]>([])
  const [name, setName] = useState('')
  const [sig, setSig] = useState<string>()
  const [no, setNo] = useState<string | null>(null)
  const [ask, setAsk] = useState('')
  return <div className="public"><Loaded from={data}>{d => {
    const open = d.state === 'sent' || d.state === 'viewed'
    const chosen = open ? picked : d.picked
    const totals = totalsOf(d, chosen)
    const cur = d.rules.currency
    const decide = (approve: boolean, thanks: string) => act(async () => { await api('site.decide', { token, n: d.n, approve, name, reason: no ?? '', picked, signature: approve ? sig : undefined }); setNo(null); await data.reload() }, thanks)
    const done = d.order ? ORDER_STAGES.indexOf(d.order.stage) : -1
    return <>
      <header className="shopbar"><a href={`#site-${d.company.slug}`}><b>{tx(d.company.name)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
      <section className="quotehero"><h1>{t(`عرض السعر لـ ${d.customer}`, `Quote for ${d.customer}`)}</h1><p>{d.number}{d.n > 1 && ` · ${t('نسخة', 'version')} ${d.n}`} · {open ? `${t('صالح لغاية', 'Valid until')} ${date(d.validUntil)}` : { approved: t('وافقت على هالعرض', 'You approved this quote'), declined: t('انرفض هالعرض', 'This quote was declined'), expired: t('خلصت مدة العرض، احكي معنا لنجدده', 'This quote has expired. Contact us to renew it') }[d.state as 'approved'] ?? ''}</p><strong>{money(totals.total, cur)}</strong></section>
      <main className="quotebody">
        {d.order && <section><h2>{t('وين صار طلبك', 'Your order')} <Badge tone="good">{d.order.number}</Badge></h2>
          <ol className="steps">{ORDER_STAGES.map((s, i) => <li key={s} className={i < done ? 'done' : i === done ? 'here' : ''}><span>{tx(ORDER[s])}</span></li>)}</ol>
          <p>{d.order.stage === 'installed' ? t('خلص التركيب، يعطيكم العافية.', 'Everything is fitted. Thank you.') : `${t('التسليم المتوقع', 'Expected by')} ${date(d.order.due)}`}</p>
          {d.order.paid > 0 ? <p>{t('اندفع', 'Paid')} {money(d.order.paid, cur)} {t('من', 'of')} {money(d.order.total, cur)}</p>
            : d.demo && d.order.deposit > 0 && <><Button kind="main" disabled={busy} onClick={() => act(async () => { await api('site.payDemo', { token }); await data.reload() })}>{t('ادفع الدفعة الأولى', 'Pay the deposit')} {money(d.order.deposit, cur)}</Button><p className="muted">{t('دفع تجريبي: ما في بطاقة ولا مبلغ حقيقي.', 'Demo payment: no card and no real money.')}</p></>}</section>}
        {ui.panels?.customer && <ui.panels.customer token={token} onChanged={() => void data.reload()} />}
        <section><h2>{t('شو بيشمل', 'What is included')}</h2>
          {d.lines.map(l => <article key={l.id} className={`line ${l.status}`}><ui.LinePicture input={l.input} slug={d.company.slug} /><div><h3>{l.room && `${l.room}: `}{tx(l.title)}{l.qty > 1 && ` × ${l.qty}`}</h3><p>{l.specs.map(s => tx(s.value)).join(' · ')}</p>
            {ui.LineDrawing && <ui.LineDrawing input={l.input} slug={d.company.slug} on="customer" />}
            {l.status === 'optional' && <label className="check"><input type="checkbox" disabled={!open} checked={chosen.includes(l.id)} onChange={e => setPicked(e.target.checked ? [...picked, l.id] : picked.filter(x => x !== l.id))} /><span>{t('ضيفها على العرض', 'Add this to my quote')}</span></label>}</div><strong>{money(l.unitPrice * l.qty, cur)}</strong></article>)}
          {d.note && <p className="notice">{d.note}</p>}
          <TotalsBox totals={totals} currency={cur} taxName={tx(d.rules.taxName)} taxPct={d.rules.taxPct} inclusive={d.rules.taxInclusive}><dt>{t('الدفعة الأولى', 'Deposit')} {d.rules.depositPct}%</dt><dd>{money(totals.deposit, cur)}</dd></TotalsBox>
          {tx(d.rules.terms) && <details><summary>{t('الشروط', 'Terms')}</summary><p>{tx(d.rules.terms)}</p></details>}</section>
        {open && <section className="decide"><h2>{t('موافق؟ وقّع هون', 'Happy with it? Sign here')}</h2><TextField label={t('اسمك الكامل', 'Your full name')} autoComplete="name" value={name} onChange={setName} /><Signature onChange={setSig} />
          <div className="row"><Button kind="main" disabled={busy || !name.trim() || !sig} onClick={() => decide(true, t('شكراً، وصلتنا موافقتك', 'Thank you, we have your approval'))}>{t('وافق على', 'Approve')} {money(totals.total, cur)}</Button><Button kind="quiet" onClick={() => setNo('')}>{t('مو مناسبني', 'Decline')}</Button></div>
          {no !== null && <><Area label={t('شو اللي ما ناسبك؟ (اختياري)', 'What did not suit you? (optional)')} value={no} onChange={setNo} /><Button kind="danger" disabled={busy} onClick={() => decide(false, t('وصلنا جوابك', 'We have your answer'))}>{t('ارفض العرض', 'Decline the quote')}</Button></>}</section>}
        {d.signedBy && <section><h2>{t('الموافقة', 'Approval')}</h2><p>{d.signedBy} · {date(d.decidedAt)}</p>{d.signature && <img className="sigimg" src={d.signature} alt={t('التوقيع', 'Signature')} />}</section>}
        <section><h2>{t('عندك سؤال؟', 'Any questions?')}</h2>{d.messages.length > 0 && <ul className="chat">{d.messages.map((m, i) => <li key={i} className={m.from === 'customer' ? 'staff' : 'customer'}>{m.text}<small>{m.by}</small></li>)}</ul>}
          <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('site.message', { token, text: ask }); setAsk(''); await data.reload() }, t('وصل سؤالك', 'Question sent')) }}><input aria-label={t('سؤالك', 'Your question')} placeholder={t('اكتب سؤالك أو التعديل اللي بدك ياه', 'Ask a question or request a change')} value={ask} onChange={e => setAsk(e.target.value)} required maxLength={1000} /><Button type="submit" disabled={busy}>{t('ابعت', 'Send')}</Button></form>
          <p className="muted">{tx(d.company.name)} · <span dir="ltr">{d.company.phone}</span></p></section>
      </main></>
  }}</Loaded></div>
}

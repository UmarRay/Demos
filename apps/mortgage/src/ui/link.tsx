import { yearsAr } from './charts'
import type { Out } from '@sys/core'
import { Area, Badge, Button, Check, Loaded, MoneyField, NumField, TextField, useAction, useApp, useLoad } from '@sys/ui'
import { useEffect, useState } from 'react'
import type { MortgageMethods } from '../system'
import { FILE_STAGES } from '../system/model'
import { yearAt } from '../system/engine'
import { House } from './house'
import { Compare, Letter, useMethods, useSpan, whole } from './shared'
import { DOC, FILE } from './words'

type View = Out<MortgageMethods['site.quote']>
/** The page behind the link a borrower receives. */
export function PlanLink({ token }: { token: string }) {
  const api = useMethods()
  const data = useLoad(() => api('site.quote', { token }), [token])
  return <div className="public"><Loaded from={data}>{d => <Body key={d.n} d={d} token={token} reload={data.reload} />}</Loaded></div>
}

function Body({ d, token, reload }: { d: View; token: string; reload(): Promise<void> }) {
  const { t, tx, date, lang, setLang } = useApp()
  const api = useMethods()
  const { busy, act } = useAction()
  const cur = d.currency, money = (n: number) => whole(n, cur)
  const [years, setYears] = useState(d.stayYears)
  const [pick, setPick] = useState(d.chosenId ?? '')
  const [f, set] = useState({ name: '', understood: false })
  const [no, setNo] = useState<string | null>(null)
  const [text, setText] = useState('')
  const open = d.state === 'sent' || d.state === 'viewed'
  const picked = d.scenarios.findIndex(s => s.id === pick)
  const focus = d.scenarios.find(s => s.id === (pick || d.recommendedId)) ?? d.scenarios[0]
  const owned = d.facts.price > 0 ? Math.max(0, 1 - yearAt(focus.calc.years, years).balance / d.facts.price) : 0
  const decide = (scenarioId: string | null, done: string) => act(async () => { await api('site.decide', { token, n: d.n, scenarioId, ...f, reason: no ?? '' }); setNo(null); await reload() }, done)
  const at = d.file ? FILE_STAGES.indexOf(d.file.stage) : -1
  return <>
    <header className="shopbar"><a href={`#site-${d.slug}`}><b>{tx(d.company)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
    {d.demo && <p className="demoband">{t('نسخة تجريبية: الفوائد والرسوم هون من اختراعنا، ومو عرض تمويل.', 'Demo: the rates and fees here are invented. This is not a loan offer.')}</p>}
    <section className="planhero"><div><h1>{t(`خياراتك للبيت يا ${d.customer}`, `Your home loan options, ${d.customer}`)}</h1>
      <p>{[d.facts.property, d.facts.price > 0 && money(d.facts.price), d.number + (d.n > 1 ? ` / ${d.n}` : '')].filter(Boolean).join(' · ')}</p>
      <p>{open ? `${t('الأرقام محسوبة لغاية', 'Figures hold until')} ${date(d.validUntil)}` : { approved: t('اخترت قرضك، وتحت بتشوف وين صار ملفك.', 'You chose your loan. Your file’s progress is below.'), declined: t('خبّرتنا إنه ما ناسبك.', 'You told us this did not suit you.'), expired: t('خلصت مدة هالأرقام، اطلب نسخة محدّثة.', 'These figures have expired. Ask us for an update.') }[d.state as 'approved'] ?? ''}</p>
      {d.message && <blockquote><p>{d.message}</p>{d.officer && <footer>{d.officer} · {tx(d.company)}</footer>}</blockquote>}
      {d.video && <a className="btn plain" href={d.video} target="_blank" rel="noreferrer">{t('شوف فيديو الشرح', 'Watch the explanation')}</a>}</div>
      <figure><House share={owned} label={t(`${Math.round(owned * 100)}% من البيت إلك`, `${Math.round(owned * 100)}% of the home is yours`)} /><figcaption>{t(`مع «\u2068${tx(focus.calc.title)}\u2069» بيصير ${Math.round(owned * 100)}% من البيت إلك بعد ${yearsAr(years)}`, `With “\u2068${tx(focus.calc.title)}\u2069”, ${Math.round(owned * 100)}% of the home is yours after ${years} ${years === 1 ? 'year' : 'years'}`)}</figcaption></figure></section>
    <main className="planbody">
      {d.file && <section className="panel"><h2>{t('وين صار ملفك', 'Your loan file')} <Badge tone="good">{d.file.number}</Badge></h2><ol className="steps">{FILE_STAGES.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'here' : ''}><span>{tx(FILE[s])}</span></li>)}</ol>
        {d.file.stage === 'funded' ? <p>{t('انصرف القرض. مبروك البيت!', 'The loan is funded. Congratulations on your home!')}</p> : <><p>{t('التوقيع المتوقع', 'Expected closing')} {date(d.file.closing)}</p><ul className="docs">{d.file.docs.map((x, i) => <li key={i}><span>{tx(x.name)}</span><Badge tone={DOC[x.state][1]}>{tx(DOC[x.state][0])}</Badge>{x.note && <small>{x.note}</small>}</li>)}</ul><p className="muted">{t('سلّم الأوراق للمستشار مباشرة. الرفع من هون لسا مو موصول.', 'Give documents to your adviser directly. Uploading here is not connected yet.')}</p></>}</section>}
      <Compare options={d.scenarios.map(s => ({ id: s.id, calc: s.calc, about: s.about, borrowerPaysSubsidy: s.borrowerPaysSubsidy }))} now={d.now} facts={d.facts} rules={d.rules} currency={cur} years={years} onYears={setYears} recommendedId={d.recommendedId} chosenId={d.chosenId}
        footer={open ? o => <Button className="full" kind={pick === o.id ? 'main' : 'plain'} aria-pressed={pick === o.id} onClick={() => { setPick(o.id); document.getElementById('decide')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }}>{pick === o.id ? t('هاد اللي بدي ياه', 'This is the one') : t('بدي هاد', 'I want this one')}</Button> : undefined} />
      <WhatIf d={d} token={token} />
      {open && <section className="decide" id="decide"><h2>{t('جاهز تكفّي؟', 'Ready to go on?')}</h2><p>{t('اختيارك بيفتح ملف القرض وبيبلّش جمع الأوراق. مو توقيع عقد، وبتقدر تغيّر رأيك.', 'Your choice opens a loan file and starts the paperwork. It is not a contract, and you can change your mind.')}</p>
        <fieldset><legend>{t('أي خيار؟', 'Which option?')}</legend>{d.scenarios.map((s, i) => <label key={s.id} className="check"><input type="radio" name="plan" checked={pick === s.id} onChange={() => setPick(s.id)} /><span><Letter i={i} /> {tx(s.calc.title)} · {money(s.calc.housing)} {t('بالشهر', 'a month')}</span></label>)}</fieldset>
        <TextField label={t('اسمك الكامل', 'Your full name')} autoComplete="name" value={f.name} onChange={name => set({ ...f, name })} maxLength={200} /><Check label={t('فهمت إن الأرقام تقديرية وإن الموافقة النهائية بعد دراسة الملف', 'I understand that the figures are estimates and that approval follows a full review')} value={f.understood} onChange={understood => set({ ...f, understood })} />
        <div className="row"><Button kind="main" disabled={busy || picked < 0 || !f.name.trim() || !f.understood} onClick={() => decide(pick, t('وصلنا اختيارك', 'We have your choice'))}>{t('أكّد اختياري', 'Confirm my choice')}</Button><Button kind="quiet" onClick={() => setNo('')}>{t('ما ناسبني ولا واحد', 'None of these suit me')}</Button></div>
        {no !== null && <><Area label={t('شو اللي ما ناسبك؟ (اختياري)', 'What did not suit you? (optional)')} value={no} onChange={setNo} /><Button kind="danger" disabled={busy} onClick={() => decide(null, t('وصلنا جوابك', 'We have your answer'))}>{t('ابعت الجواب', 'Send my answer')}</Button></>}</section>}
      <section className="panel"><h2>{t('عندك سؤال؟', 'Any questions?')}</h2>{d.messages.length > 0 && <ul className="chat">{d.messages.map((m, i) => <li key={i} className={m.from === 'customer' ? 'staff' : 'customer'}>{m.text}<small>{m.by}</small></li>)}</ul>}
        <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('site.message', { token, text }); setText(''); await reload() }, t('وصل سؤالك', 'Question sent')) }}><input aria-label={t('سؤالك', 'Your question')} placeholder={t('اكتب سؤالك أو خيار تاني بدك تشوفه', 'Ask a question or for another option')} value={text} onChange={e => setText(e.target.value)} required maxLength={1000} /><Button type="submit" disabled={busy}>{t('ابعت', 'Send')}</Button></form><p className="muted">{tx(d.company)} · <span dir="ltr">{d.phone}</span></p></section>
      <p className="legal">{tx(d.rules.disclaimer)}</p>
    </main></>
}

function WhatIf({ d, token }: { d: View; token: string }) {
  const { t, tx } = useApp()
  const api = useMethods()
  const span = useSpan()
  const [id, setId] = useState(d.recommendedId || d.scenarios[0].id)
  const base = d.scenarios.find(s => s.id === id)!
  const [w, set] = useState({ biweekly: base.biweekly, extraMonthly: base.extraMonthly, onceAmount: 0, onceMonth: 12 })
  const [res, setRes] = useState<View['scenarios'][number]['calc'] | null>(null)
  // Compared with the same loan paid exactly as due, so the gain is the borrower's own.
  const [plain, setPlain] = useState<View['scenarios'][number]['calc'] | null>(null)
  useEffect(() => { let live = true; setPlain(null); api('site.whatif', { token, scenarioId: id, biweekly: false, extraMonthly: 0, onceAmount: 0, onceMonth: 12 }).then(r => { if (live) setPlain(r) }, () => {}); return () => { live = false } }, [id]) // eslint-disable-line
  useEffect(() => { let live = true; const x = setTimeout(() => { api('site.whatif', { token, scenarioId: id, ...w }).then(r => { if (live) setRes(r) }, () => {}) }, 250); return () => { live = false; clearTimeout(x) } }, [id, JSON.stringify(w)]) // eslint-disable-line
  const money = (n: number) => whole(n, d.currency)
  const sooner = plain && res ? plain.payoffMonth - res.payoffMonth : 0, saved = plain && res ? plain.years.at(-1)!.interest - res.years.at(-1)!.interest : 0
  return <section className="panel whatif"><h2>{t('شو بيصير لو دفعت أكتر؟', 'What if you paid more?')}</h2>
    <div className="chips" role="group" aria-label={t('الخيار', 'Option')}>{d.scenarios.map((s, i) => <button key={s.id} type="button" aria-pressed={id === s.id} onClick={() => { setId(s.id); set({ ...w, biweekly: s.biweekly, extraMonthly: s.extraMonthly }) }}><Letter i={i} /> {tx(s.calc.title)}</button>)}</div>
    <div className="grid3"><MoneyField currency={d.currency} label={t('زيادة كل شهر', 'Extra every month')} value={w.extraMonthly} onChange={n => set({ ...w, extraMonthly: Math.max(0, n) })} /><MoneyField currency={d.currency} label={t('دفعة مرة وحدة', 'One extra payment')} value={w.onceAmount} onChange={n => set({ ...w, onceAmount: Math.max(0, n) })} />{w.onceAmount > 0 && <NumField label={t('بأي شهر من القرض', 'In which month')} value={w.onceMonth} onChange={n => set({ ...w, onceMonth: Math.min(480, Math.max(1, Math.round(n))) })} />}</div>
    <Check label={t('نص قسط كل أسبوعين بدل قسط بالشهر', 'Half a payment every two weeks instead of monthly')} value={w.biweekly} onChange={biweekly => set({ ...w, biweekly })} />
    <p className="result" aria-live="polite">{sooner > 0 ? <>{t('بتخلص قبل', 'You finish')} <strong>{span(sooner)}</strong> {t('وبتوفّر', 'sooner and save')} <strong>{money(saved)}</strong> {t('فوائد', 'in interest')}.</> : t('زيد مبلغ لتشوف قديش بتوفّر.', 'Add an amount to see what you save.')}</p></section>
}


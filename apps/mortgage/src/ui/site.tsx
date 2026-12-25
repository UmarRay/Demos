import { yearsAr } from './charts'
import type { Out } from '@sys/core'
import { Booking, Button, Loaded, MoneyField, NumField, useApp, useLoad } from '@sys/ui'
import { useEffect, useMemo, useState } from 'react'
import type { MortgageMethods } from '../system'
import type { Goal } from '../system/model'
import { yearAt } from '../system/engine'
import { House } from './house'
import { rateText, useMethods, useSpan, whole } from './shared'

type Shop = Out<MortgageMethods['site.company']>
type Offer = Out<MortgageMethods['site.loans']>
export function Site({ slug }: { slug: string }) {
  const api = useMethods()
  const data = useLoad(async () => { const [shop, offer] = await Promise.all([api('site.company', { slug }), api('site.loans', { slug })]); return { shop, offer } }, [slug])
  return <div className="public"><Loaded from={data}>{d => <Front slug={slug} {...d} />}</Loaded></div>
}

/** Waits for typing to stop. */
function useSettled<T>(value: T, wait = 300) {
  const [v, set] = useState(value)
  const key = JSON.stringify(value)
  useEffect(() => { const x = setTimeout(() => set(value), wait); return () => clearTimeout(x) }, [key]) // eslint-disable-line
  return v
}

function Front({ slug, shop, offer }: { slug: string; shop: Shop; offer: Offer }) {
  const { t, tx, lang, setLang } = useApp()
  const api = useMethods()
  const span = useSpan()
  const cur = shop.currency, money = (n: number) => whole(n, cur)
  const [mode, setMode] = useState<Goal | 'afford'>('purchase')
  const [f, set] = useState({ price: 30_000_000, down: 6_000_000, income: 850_000, debts: 40_000, cashOut: 0, balance: 21_000_000, ratePct: 8, payment: 178_000 })
  const [pick, setPick] = useState(offer.products[0]?.id ?? '')
  const [marked, setMarked] = useState<string[]>([])
  const [year, setYear] = useState(10)
  const up = (p: Partial<typeof f>) => set({ ...f, ...p })
  const goal: Goal = mode === 'refinance' ? 'refinance' : 'purchase'
  const afford = mode === 'afford'
  const typed = useSettled({ f, afford, pick })
  const { debts: _debts, ...numbers } = f
  const limit = useLoad(() => typed.afford && typed.pick ? api('site.afford', { slug, income: typed.f.income, debts: typed.f.debts, down: typed.f.down, productId: typed.pick }) : Promise.resolve(null), [JSON.stringify(typed)])
  const price = afford ? limit.data?.price ?? 0 : f.price
  const input = useMemo(() => ({ ...numbers, goal, price }), [JSON.stringify(numbers), goal, price]) // eslint-disable-line
  const ask = useSettled(input)
  const result = useLoad(() => ask.price > 0 && offer.products.length ? api('site.compare', { slug, input: ask }) : Promise.resolve(null), [JSON.stringify(ask)])
  const shown = offer.products.some(p => p.ratePct !== null)
  const options = result.data?.options ?? []
  const main = options.find(o => o.productId === pick) ?? options[0]
  const c = main?.calc
  const usable = c && !c.problems.length
  const share = usable && price > 0 ? 1 - yearAt(c.years, year).balance / price : 0
  const toggle = (id: string) => setMarked(marked.includes(id) ? marked.filter(x => x !== id) : [...marked, id].slice(-4))
  return <>
    <header className="shopbar"><a href={`#site-${slug}`}><b>{tx(shop.name)}</b></a><button type="button" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button></header>
    {offer.demo && <p className="demoband">{t('موقع تجريبي: كل الفوائد والرسوم والأسماء من اختراعنا، ومو عرض تمويل.', 'Demo site: every rate, fee and name is invented. This is not a loan offer.')}</p>}
    <main>
      <section className="calc"><div className="ask"><h1>{t('شوف قسطك قبل ما تختار بيتك', 'See your payment before you choose your home')}</h1><p>{tx(shop.intro)}</p>
        {shown && <><div className="chips" role="group" aria-label={t('شو بدك تحسب؟', 'What do you want to work out?')}>{([['purchase', t('بدي أشتري', 'I am buying')], ['refinance', t('عندي قرض وبدي أحسّنه', 'I have a loan to improve')], ['afford', t('لأي سعر بقدر أوصل؟', 'What can I afford?')]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}</div>
          <div className="grid2">{afford ? <><MoneyField currency={cur} label={t('دخل البيت بالشهر', 'Household income a month')} value={f.income} onChange={income => up({ income })} /><MoneyField currency={cur} label={t('أقساط ديونك بالشهر', 'Debt payments a month')} value={f.debts} onChange={debts => up({ debts })} /><MoneyField currency={cur} label={t('الدفعة الأولى الجاهزة', 'Down payment you have')} value={f.down} onChange={down => up({ down })} /></>
            : <><MoneyField currency={cur} label={goal === 'purchase' ? t('سعر البيت', 'Home price') : t('قيمة بيتك اليوم', 'What your home is worth')} value={f.price} onChange={price => up({ price })} />
              {goal === 'purchase' ? <MoneyField currency={cur} label={t('الدفعة الأولى', 'Down payment')} hint={f.price > 0 ? rateText((f.down / f.price) * 100) : undefined} value={f.down} onChange={down => up({ down })} />
                : <><MoneyField currency={cur} label={t('الباقي من قرضك', 'What you still owe')} value={f.balance} onChange={balance => up({ balance })} /><NumField label={t('فائدتك الحالية', 'Your current rate')} suffix="%" value={f.ratePct} onChange={ratePct => up({ ratePct })} /><MoneyField currency={cur} label={t('قسطك الحالي بالشهر', 'Your payment now')} value={f.payment} onChange={payment => up({ payment })} /><MoneyField currency={cur} label={t('كاش بدك ياه (اختياري)', 'Cash you need (optional)')} value={f.cashOut} onChange={cashOut => up({ cashOut })} /></>}</>}</div></>}
        {!shown && <p className="notice">{t('الفوائد بتتحدد حسب وضعك. احجز استشارة ومنحسبلك مجاناً.', 'Rates depend on your situation. Book a consultation and we will work it out for free.')}</p>}</div>
        {shown && <div className="answer" aria-live="polite">
          <div><p>{afford ? t('بتقدر توصل لبيت سعره', 'You could reach a home of') : t('قسطك التقريبي بالشهر', 'Your estimated monthly payment')}</p><strong className="huge">{afford ? money(price) : usable ? money(c.housing) : '–'}</strong>
            {c && !usable && c.problems.map((p, i) => <p key={i}>{tx(p)}</p>)}
            {usable && <p>{afford && `${t('بقسط', 'paying')} ${money(c.housing)} ${t('بالشهر', 'a month')} · `}{tx(c.title)} · {rateText(c.ratePct)}</p>}
            {usable && c.savingMonthly !== null && !afford && <p className="save">{c.savingMonthly > 0 ? `${t('بتوفّر', 'You save')} ${money(c.savingMonthly)} ${t('بالشهر عن قرضك الحالي', 'a month compared with today')}${c.breakEven ? ` · ${t('وبتسترد الرسوم بعد', 'fees earned back in')} ${span(c.breakEven)}` : ''}` : t('بهالأرقام قرضك الحالي أوفر بالشهر.', 'With these numbers your current loan costs less a month.')}</p>}
            {afford && limit.data?.price === 0 && <p>{t('الأقساط الحالية ما بتترك مجال، احكي معنا لنرتبها.', 'Current payments leave no room yet. Talk to us about reordering them.')}</p>}</div>
          {usable && <div className="own"><House share={share} label={t(`${Math.round(share * 100)}% من البيت إلك`, `${Math.round(share * 100)}% of the home is yours`)} /><label><span>{t(`بعد ${yearsAr(year)} بيصير ${Math.round(share * 100)}% من البيت إلك`, `After ${year} ${year === 1 ? 'year' : 'years'}, ${Math.round(share * 100)}% of the home is yours`)}</span><input type="range" min={1} max={30} value={year} aria-label={t('عدد السنين', 'Years')} onChange={e => setYear(Number(e.target.value))} /></label></div>}
        </div>}</section>
      {options.length > 0 && <section className="band"><h2>{t('نفس الأرقام على كل قروضنا', 'The same numbers on every loan we offer')}</h2><p className="muted">{t('علّم اللي عجبوك وابعتهم للمستشار مع طلبك.', 'Mark the ones you like and send them to an adviser with your request.')}</p>
        <div className="offers">{options.map(o => { const p = offer.products.find(x => x.id === o.productId)!, k = o.calc, ok = !k.problems.length; return <article key={o.productId} className={o.productId === main?.productId ? 'on' : ''}><h3>{tx(p.name)}</h3><p>{tx(p.about)}</p><p className="monthly"><strong>{ok ? money(k.housing) : '–'}</strong><span>{t('بالشهر', 'a month')}</span></p>
          {ok ? <dl className="facts"><dt>{t('الفائدة', 'Rate')}</dt><dd>{rateText(k.ratePct)}</dd><dt>{t('كل الفوائد لآخر القرض', 'All interest to the end')}</dt><dd>{money(k.years.at(-1)!.interest)}</dd><dt>{t('المطلوب يوم التوقيع', 'Needed at closing')}</dt><dd>{money(k.cashToClose)}</dd></dl> : k.problems.map((x, i) => <p key={i} className="problem">{tx(x)}</p>)}
          {k.steps[0] && ok && <p className="step">{t(`بيصير القسط ${money(k.steps[0].payment)} من السنة ${Math.floor((k.steps[0].month - 1) / 12) + 1}`, `Loan payment becomes ${money(k.steps[0].payment)} from year ${Math.floor((k.steps[0].month - 1) / 12) + 1}`)}</p>}
          <div className="row"><Button small disabled={!ok} aria-pressed={o.productId === main?.productId} onClick={() => setPick(o.productId)}>{t('احسب عليه فوق', 'Use above')}</Button><label className="check"><input type="checkbox" disabled={!ok} checked={marked.includes(o.productId)} onChange={() => toggle(o.productId)} /><span>{t('عجبني', 'I like it')}</span></label></div></article> })}</div></section>}
      <section className="band tinted" id="talk"><div className="booking"><div><h2>{t('احكي مع مستشار', 'Talk to an adviser')}</h2><p>{t('بتوصله أرقامك متل ما كتبتها، وبيجهزلك مقارنة كاملة على رابط خاص فيك.', 'They get your numbers as you typed them, and prepare a full comparison on a private link.')}</p>
        {shown && usable && <dl className="facts sent"><dt>{t('رح نبعت', 'We will send')}</dt><dd>{goal === 'purchase' ? t(`شراء بسعر ${money(price)} ودفعة أولى ${money(f.down)}`, `A purchase at ${money(price)} with ${money(f.down)} down`) : t(`إعادة تمويل رصيد ${money(f.balance)}`, `A refinance of ${money(f.balance)}`)}</dd><dt>{t('القروض', 'Loans')}</dt><dd>{(marked.length ? marked : [main!.productId]).map(id => tx(offer.products.find(p => p.id === id)?.name)).join('، ')}</dd></dl>}
        <p className="muted">{t('ما تبعت أرقام حسابات أو صور هويات من هون.', 'Please do not send account numbers or ID photos here.')}</p></div>
        <Booking slug={slug} shop={shop} onDone={() => setMarked([])} lines={shown && usable ? [{ room: '', qty: 1, input: { ...input, income: f.income, productIds: marked.length ? marked : [main!.productId] } }] : []} /></div></section>
      <p className="legal">{tx(offer.disclaimer)}</p>
    </main>
    <footer className="shopfoot"><b>{tx(shop.name)}</b><span>{tx(shop.address)}</span><span dir="ltr">{shop.phone}</span><span dir="ltr">{shop.email}</span></footer></>
}

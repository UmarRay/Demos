import { latest, versionTotals, type Line } from '@sys/core'
import type { ReactNode } from 'react'
import { Button, Loaded, useApi, useApp, useLoad } from './kit'
import { PAY } from './labels'
import { TotalsBox } from './sales'

export function Sheet({ title, number, date: when, to, back, children }: { title: string; number: string; date: string; to: string[]; back: string; children: ReactNode }) {
  const { t, tx, me, date, installed } = useApp()
  const c = me.company!
  return <div className="paperwrap"><div className="noprint row"><a className="btn plain" href={`#${back}`}>{t('رجوع', 'Back')}</a>{installed ? <Button kind="main" onClick={() => print()}>{t('طباعة أو حفظ PDF', 'Print or save as PDF')}</Button> : <span>{t('الطباعة وحفظ PDF بيشتغلوا بالنسخة المركّبة على سيرفر.', 'Printing and PDF work in the installed version.')}</span>}</div>
    <article className="paper"><header><div><h1>{title}</h1><p>{number} · {date(when)}</p></div><div><b>{tx(c.name)}</b><p>{tx(c.settings.address)}</p><p dir="ltr">{c.settings.phone}</p></div></header><p className="to">{to.filter(Boolean).join(' · ')}</p>{children}</article></div>
}
const Items = ({ lines, currency, draw }: { lines: Line[]; currency?: string; draw?: boolean }) => {
  const { t, tx, ui, money } = useApp()
  return <table><thead><tr><th>{t('الغرفة', 'Room')}</th><th>{t('البند', 'Item')}</th><th>{t('العدد', 'Qty')}</th>{currency && <th>{t('السعر', 'Price')}</th>}</tr></thead><tbody>{lines.map(l => <tr key={l.id}><td>{l.room}</td><td><b>{tx(l.calc.title)}</b><br />{l.calc.specs.filter(s => !s.staff).map(s => `${tx(s.label)}: ${tx(s.value)}`).join(' · ')}{draw && ui.LineDrawing && <ui.LineDrawing input={l.input} on="quote" />}</td><td>{l.qty}</td>{currency && <td>{money(l.calc.unitPrice * l.qty, currency)}</td>}</tr>)}</tbody></table>
}
export function PrintQuote({ id }: { id: string }) {
  const { t, tx, date, money } = useApp()
  const api = useApi()
  const data = useLoad(() => api('quotes.get', { id }), [id])
  return <Loaded from={data}>{({ quote, customer }) => { const v = latest(quote), x = versionTotals(v), shown = v.lines.filter(l => l.status === 'included' || l.status === 'optional')
    return <Sheet title={t('عرض سعر', 'Quote')} number={`${quote.number}${v.n > 1 ? ` / ${v.n}` : ''}`} date={v.sentAt ?? v.createdAt} to={[customer.name, customer.address, customer.phone]} back={`app-quote-${id}`}>
      <Items lines={shown.filter(l => l.status === 'included' || v.picked.includes(l.id))} currency={v.rules.currency} draw />
      <TotalsBox totals={x} currency={v.rules.currency} taxName={tx(v.rules.taxName)} taxPct={v.rules.taxPct} inclusive={v.rules.taxInclusive}><dt>{t('الدفعة الأولى', 'Deposit')}</dt><dd>{money(x.deposit, v.rules.currency)}</dd></TotalsBox>
      {shown.some(l => l.status === 'optional' && !v.picked.includes(l.id)) && <><h2>{t('خيارات إضافية، مو محسوبة', 'Optional extras, not included')}</h2><Items lines={shown.filter(l => l.status === 'optional' && !v.picked.includes(l.id))} currency={v.rules.currency} /></>}
      {v.note && <p>{v.note}</p>}{v.validUntil && <p>{t('صالح لغاية', 'Valid until')} {date(v.validUntil)}</p>}<p className="terms">{tx(v.rules.terms)}</p>{v.signedBy && <p>{t('وافق عليه', 'Approved by')} {v.signedBy} · {date(v.decidedAt)}</p>}</Sheet> }}</Loaded>
}
export function PrintOrder({ id, kind }: { id: string; kind: 'factory' | 'invoice' }) {
  const { t, tx, ui, date, money } = useApp()
  const api = useApi()
  const data = useLoad(() => api('orders.get', { id }), [id])
  return <Loaded from={data}>{({ order: o, customer }) => {
    if (kind === 'factory') return <Sheet title={t('ورقة الورشة', 'Workshop sheet')} number={o.number} date={o.createdAt} to={[customer.name, customer.address, `${t('التسليم', 'Due')} ${date(o.due)}`]} back={`app-order-${id}`}>
      {o.lines.map((l, i) => <section key={l.id} className="job"><h2>{i + 1}. {l.room && `${l.room}: `}{tx(l.calc.title)} × {l.qty}</h2><dl>{l.calc.specs.map((s, n) => <div key={n}><dt>{tx(s.label)}</dt><dd>{tx(s.value)}</dd></div>)}</dl>{ui.LineDrawing && <ui.LineDrawing input={l.input} on="factory" />}{l.note && <p><b>{t('ملاحظة:', 'Note:')}</b> {l.note}</p>}<p className="ticks"><span>{t('انقص', 'Cut')}</span><span>{t('انعمل', 'Made')}</span><span>{t('انفحص', 'Checked')}</span></p></section>)}{o.workNote && <p>{o.workNote}</p>}</Sheet>
    const paid = o.payments.reduce((n, p) => n + p.amount, 0)
    return <Sheet title={t('فاتورة', 'Invoice')} number={o.number.replace('O-', 'INV-')} date={o.createdAt} to={[customer.name, customer.address, customer.phone]} back={`app-order-${id}`}>
      <Items lines={o.lines.filter(l => l.status !== 'internal')} currency={o.currency} />
      <dl className="totals"><dt>{t('المجموع قبل الخصم', 'Subtotal')}</dt><dd>{money(o.totals.subtotal, o.currency)}</dd>{o.totals.discount > 0 && <><dt>{t('خصم', 'Discount')}</dt><dd>{money(-o.totals.discount, o.currency)}</dd></>}{o.totals.tax > 0 && <><dt>{t('الضريبة', 'Tax')}</dt><dd>{money(o.totals.tax, o.currency)}</dd></>}<dt className="big">{t('المجموع', 'Total')}</dt><dd className="big">{money(o.totals.total, o.currency)}</dd>
        {o.payments.map(p => <div key={p.id} className="contents"><dt>{tx(PAY[p.method])} {date(p.at)}</dt><dd>{money(-p.amount, o.currency)}</dd></div>)}<dt className="big">{t('الباقي', 'Balance due')}</dt><dd className="big">{money(o.totals.total - paid, o.currency)}</dd></dl></Sheet>
  }}</Loaded>
}

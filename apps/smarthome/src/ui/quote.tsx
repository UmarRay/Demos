import { latest, randomId, type LineStatus, type Quote } from '@sys/core'
import { Area, Badge, Button, Loaded, Modal, TextField, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { SmartMethods } from '../system'
import type { LineInput } from '../system/input'

/** Above the lines of a quote: does the equipment work together, who checked it, and actions on whole rooms. */
export function QuotePanel({ quote, editable, onChanged }: { quote: Quote; editable: boolean; onChanged(): void }) {
  const { t, tx, has, date } = useApp()
  const api = useApi<SmartMethods>()
  const v = latest(quote)
  const data = useLoad(() => api('review.get', { quoteId: quote.id }), [quote])
  const { busy, act } = useAction()
  const [note, setNote] = useState<string | null>(null)
  const [copy, setCopy] = useState<{ from: string; to: string } | null>(null)
  const rooms = [...new Set(v.lines.map(l => l.room))].filter(Boolean)
  const change = (lines: typeof v.lines) => act(async () => {
    await api('quotes.save', { id: quote.id, n: v.n, discount: v.discount, note: v.note, reprice: false, lines: lines.map(({ calc: _, ...l }) => l as typeof l & { input: LineInput }) })
    onChanged()
  }, t('انحفظ', 'Saved'))
  if (!v.lines.length) return null
  return <section className="panel check-panel"><Loaded from={data}>{({ result: r, review }) => {
    const bad = r.checks.filter(c => !c.ok).length
    return <><div className="row between"><h2>{t('فحص المهندس', 'Engineering check')} {r.checks.length > 0 && (bad ? <Badge tone="bad">{t('في نقص', 'Something is short')}</Badge> : <Badge tone="good">{t('كل شي كافي', 'All covered')}</Badge>)}</h2>
      {has('orders') && !review?.current && <Button small onClick={() => setNote(review?.note ?? '')}>{t('راجعته وموافق', 'Reviewed and approved')}</Button>}</div>
      {r.checks.length > 0 && <ul className="gauges">{r.checks.map((c, i) => <li key={i} className={c.ok ? '' : 'bad'}><span>{tx(c.label)}</span><i><b style={{ width: `${Math.min(100, c.have ? (c.need / c.have) * 100 : 100)}%` }} /></i><strong>{t(`بدنا ${c.need} من ${c.have}`, `${c.need} of ${c.have}`)} {c.unit}</strong></li>)}</ul>}
      <p className="muted">{r.watts > 0 && t(`كهرباء الأجهزة ${r.watts} واط، وحرارة ${r.btu} BTU بالساعة. `, `Equipment draws ${r.watts} W and gives off ${r.btu} BTU an hour. `)}{review ? review.current ? `${t('راجعه', 'Reviewed by')} ${review.by}، ${date(review.at)}. ${review.note}` : t(`راجعه ${review.by}، بس العرض تغيّر بعدها.`, `${review.by} reviewed it, but the quote has changed since.`) : t('لسا ما راجعه مهندس.', 'No engineer has reviewed it yet.')}</p>
      {editable && rooms.length > 0 && <details><summary>{t('تعديل غرفة كاملة', 'Change a whole room')}</summary><ul className="feed">{rooms.map(room => { const mine = v.lines.filter(l => l.room === room), optional = mine.every(l => l.status === 'optional'); const status: LineStatus = optional ? 'included' : 'optional'
        return <li key={room}><div>{room}<small>{t(`${mine.length} بنود`, `${mine.length} lines`)}</small></div><div className="row end"><Button small disabled={busy} onClick={() => setCopy({ from: room, to: '' })}>{t('انسخها', 'Copy')}</Button><Button small disabled={busy} onClick={() => change(v.lines.map(l => (l.room === room && (l.status === 'included' || l.status === 'optional') ? { ...l, status } : l)))}>{optional ? t('خليها أساسية', 'Make included') : t('خليها اختيارية', 'Make optional')}</Button></div></li> })}</ul></details>}</>
  }}</Loaded>
    {note !== null && <Modal title={t('موافقة المهندس', 'Engineer’s approval')} onClose={() => setNote(null)}><Area label={t('ملاحظة للفريق', 'Note for the team')} value={note} onChange={setNote} /><footer className="row end"><Button onClick={() => setNote(null)}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy} onClick={() => act(async () => { await api('review.sign', { quoteId: quote.id, note }); setNote(null); await data.reload() }, t('تسجلت الموافقة', 'Approval recorded'))}>{t('وافق', 'Approve')}</Button></footer></Modal>}
    {copy && <Modal title={t(`نسخة عن ${copy.from}`, `Copy ${copy.from}`)} onClose={() => setCopy(null)}><form onSubmit={async e => { e.preventDefault(); const to = copy.to.trim(); if (await change([...v.lines, ...v.lines.filter(l => l.room === copy.from).map(l => ({ ...l, id: randomId(), room: to }))])) setCopy(null) }}><TextField label={t('اسم الغرفة الجديدة', 'Name of the new room')} value={copy.to} onChange={to => setCopy({ ...copy, to })} required /><footer className="row end"><Button onClick={() => setCopy(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy || !copy.to.trim()}>{t('انسخ الغرفة', 'Copy room')}</Button></footer></form></Modal>}
  </section>
}

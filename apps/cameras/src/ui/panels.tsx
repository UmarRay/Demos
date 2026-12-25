import type { Quote } from '@sys/core'
import { Button, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import type { CameraMethods } from '../system'

/** Ties a quote to the plan it was made from, and says when the plan has moved on. */
export function QuoteSurvey({ quote, editable, onChanged }: { quote: Quote; editable: boolean; onChanged(): void }) {
  const { t } = useApp()
  const api = useApi<CameraMethods>()
  const from = useLoad(() => api('surveys.ofQuote', { quoteId: quote.id }), [quote.id, quote.versions.length])
  const { busy, act } = useAction()
  const v = from.data
  if (!v) return null
  return <div className={v.changed && editable ? 'notice' : 'panel fromplan'}><p>{v.changed && editable ? t(`مخطط «${v.name}» تغيّر بعد آخر حساب.`, `The plan “${v.name}” has changed since this was calculated.`) : <>{t('محسوب من مخطط', 'Calculated from the plan')} <a href={`#app-surveys-${v.id}`}>{v.name}</a></>}</p>
    <div className="row"><Button small onClick={() => go(`app-surveys-${v.id}`)}>{t('افتح المخطط', 'Open the plan')}</Button>{v.changed && editable && <Button small kind="main" disabled={busy} onClick={() => act(async () => { await api('surveys.quote', { id: v.id, fresh: false }); await from.reload(); onChanged() }, t('تحدّث العرض من المخطط', 'Quote updated from the plan'))}>{t('حدّث البنود', 'Update the lines')}</Button>}</div></div>
}

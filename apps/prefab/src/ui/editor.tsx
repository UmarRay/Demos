import type { Supplier } from '@sys/core'
import { Button, Check, Modal, Pick, useAction, useApi, useApp, useLoad } from '@sys/ui'
import type { ReactNode } from 'react'
import type { PrefabMethods } from '../system'
import type { Model } from '../system/catalog'
import { forgetCatalog, useCatalog } from './parts'

export const EMPTY = { ar: '', en: '' }
export type Draft<T> = Omit<T, 'id' | 'companyId'> & { id?: string }

/** Catalog, suppliers and one save-and-refresh for every catalog screen. */
export function useEditor() {
  const api = useApi<PrefabMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  return { api, cat, suppliers: suppliers.data ?? [], busy, save: (fn: () => Promise<unknown>) => act(async () => { await fn(); forgetCatalog(); await cat.reload() }, t('انحفظ', 'Saved')) }
}
export type Editor = ReturnType<typeof useEditor>

export function EditModal({ title, busy, onSave, onClose, children, extra }: { title: string; busy: boolean; onSave(): unknown; onClose(): void; children: ReactNode; extra?: ReactNode }) {
  const { t } = useApp()
  return <Modal wide title={title} onClose={onClose}><form onSubmit={e => { e.preventDefault(); void onSave() }}>{children}
    <footer className="row end">{extra}<Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
export const ModelTicks = ({ ids, all, onChange }: { ids: string[]; all: Model[]; onChange(ids: string[]): void }) => {
  const { t, tx } = useApp()
  return <fieldset><legend>{t('لأي موديلات', 'For which models')}</legend><div className="row">{all.map(p => <Check key={p.id} label={tx(p.name)} value={ids.includes(p.id)} onChange={on => onChange(on ? [...ids, p.id] : ids.filter(x => x !== p.id))} />)}</div></fieldset>
}
export const SupplierPick = ({ value, onChange, all }: { value: string; onChange(v: string): void; all: Supplier[] }) => { const { t } = useApp(); return <Pick label={t('المورد', 'Supplier')} value={value} onChange={onChange} items={all.map(s => ({ id: s.id, label: s.name }))} /> }
export const Remove = ({ onClick, disabled }: { onClick(): void; disabled?: boolean }) => { const { t } = useApp(); return <Button small kind="danger" disabled={disabled} onClick={onClick}>{t('حذف', 'Remove')}</Button> }
/** The names of the models something is offered for, or "all" when that is every one. */
export function ModelNames({ ids, all }: { ids: string[]; all: Model[] }) {
  const { t, tx } = useApp()
  const on = all.filter(m => ids.includes(m.id))
  return <small>{on.length === all.length && all.length ? t('كل الموديلات', 'All models') : on.length ? on.map(m => tx(m.name)).join(t('، ', ', ')) : t('ولا موديل', 'No model')}</small>
}

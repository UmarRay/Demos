import { coreMethods, type Company, type Store, type System } from '@sys/core'
import type { Rates, Trade } from './catalog'
import { priceLine } from './engine'
import { bundleInput, lineInput, type LineInput } from './input'
import { EMPTY_RATES, readCatalog, smartMethods } from './methods'
import { TRADES, seedDemo } from './seed'

export const smarthome = {
  id: 'smarthome',
  name: { ar: 'صدى', en: 'Sada' },
  lineInput,
  /** Visitors choose ready packages; single items and work are for staff. */
  visitorInput: bundleInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: smartMethods,
  /** A new company starts with the usual trades and empty rates. */
  setup(store: Store, { id }: Company) {
    for (const t of TRADES) store.put<Trade>('trades', { ...t, id: `${id}${t.id}`.toLowerCase(), companyId: id })
    store.put<Rates>('rates', { ...EMPTY_RATES, id, companyId: id })
  },
  seedDemo,
} satisfies System<LineInput>
export const methods = { ...coreMethods(smarthome as unknown as System), ...smartMethods }
export type SmartMethods = typeof methods

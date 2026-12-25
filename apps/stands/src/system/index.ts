import { coreMethods, latest, type Quote, type System } from '@sys/core'
import { priceLine } from './engine'
import { lineInput, type LineInput } from './input'
import { readCatalog, standMethods } from './methods'
import { builtIn } from './provider'
import { seedDemo } from './seed'

const own = standMethods(builtIn)
export const stands = {
  id: 'stands',
  name: { ar: 'جَناح', en: 'Janah' },
  lineInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: own,
  /** The stand must stand in the hall by the earliest handover on the quote. */
  due: (_, quote: Quote) => latest(quote).lines.flatMap(l => { const i = l.input as LineInput; return i.type === 'stand' && i.handover && l.status === 'included' ? [i.handover] : [] }).sort()[0],
  seedDemo,
} satisfies System<LineInput>
export const methods = { ...coreMethods(stands as unknown as System), ...own }
export type StandMethods = typeof methods

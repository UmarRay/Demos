import { coreMethods, type System } from '@sys/core'
import { defaultRules, type WeddingEvent } from './catalog'
import { priceLine } from './engine'
import { lineInput, publicInput, visitorInput, type LineInput } from './input'
import { readCatalog, weddingMethods } from './methods'
import { seedDemo } from './seed'

export const weddings = {
  id: 'weddings',
  name: { ar: 'زفّة', en: 'Zaffa' },
  lineInput,
  visitorInput: visitorInput as unknown as System<LineInput>['visitorInput'],
  publicInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  /** The work is due on the day of the event. */
  due: (store, quote) => store.get<WeddingEvent>('events', quote.id)?.date || undefined,
  methods: weddingMethods,
  setup: (store, company) => { store.put('rules', defaultRules(company.id)) },
  seedDemo,
} satisfies System<LineInput>
export const methods = { ...coreMethods(weddings as unknown as System), ...weddingMethods }
export type WeddingMethods = typeof methods

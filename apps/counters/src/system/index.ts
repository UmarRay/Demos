import { coreMethods, type System } from '@sys/core'
import { priceLine } from './engine'
import { lineInput, visitorInput, type LineInput } from './input'
import { counterMethods, readCatalog, setup } from './methods'
import { seedDemo } from './seed'

export const counters = {
  id: 'counters',
  name: { ar: 'مَرمَر', en: 'Marmar' },
  lineInput,
  visitorInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input, company.settings.currency),
  // A price list's id tells a customer that other prices exist.
  publicInput: input => {
    if (input.type === 'counter') return { ...input, listId: '', alts: [] }
    const { cost: _, ...rest } = input
    return rest
  },
  methods: counterMethods,
  setup,
  seedDemo,
} satisfies System<LineInput>
export const methods = { ...coreMethods(counters as unknown as System), ...counterMethods }
export type CounterMethods = typeof methods

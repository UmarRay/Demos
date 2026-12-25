import { coreMethods, type System } from '@sys/core'
import { priceLine } from './engine'
import { lineInput, type LineInput } from './input'
import { readCatalog, wrapMethods } from './methods'
import { seedDemo, setup } from './seed'

export const wraps = {
  id: 'wraps',
  name: { ar: 'لمعة', en: 'Lamaa' },
  lineInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: wrapMethods,
  setup,
  seedDemo,
} satisfies System<LineInput>
/** The studio's own site.request replaces the shared one: it accepts cars only, never a free line with a price. */
export const methods = { ...coreMethods(wraps as unknown as System), ...wrapMethods }
export type WrapMethods = typeof methods

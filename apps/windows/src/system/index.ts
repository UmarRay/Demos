import { coreMethods, type System } from '@sys/core'
import { priceLine } from './engine'
import { lineInput, type LineInput } from './input'
import { readCatalog, windowMethods } from './methods'
import { seedDemo } from './seed'

export const windows = {
  id: 'windows',
  name: { ar: 'دَرفة', en: 'Darfeh' },
  lineInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: windowMethods,
  seedDemo,
} satisfies System<LineInput>
export const methods = { ...coreMethods(windows as unknown as System), ...windowMethods }
export type WindowMethods = typeof methods

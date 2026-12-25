import { coreMethods, type System } from '@sys/core'
import { readCatalog } from './catalog'
import { priceLine } from './engine'
import { cableLine, deviceLine, lineInput, recorderLine, type LineInput } from './input'
import { surveyMethods } from './methods'
import { seedDemo } from './seed'
import { z } from 'zod'

export const cameras = {
  id: 'cameras',
  name: { ar: 'ناطور', en: 'Natour' },
  lineInput,
  visitorInput: z.discriminatedUnion('type', [deviceLine, recorderLine, cableLine]) as z.ZodType<LineInput>,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: {},
  seedDemo,
} satisfies System<LineInput>
const core = coreMethods(cameras as unknown as System)
export const methods = { ...core, ...surveyMethods(core) }
export type CameraMethods = typeof methods

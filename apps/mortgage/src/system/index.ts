import { AppError, type System } from '@sys/core'
import { z } from 'zod'
import { mortgageMethods } from './methods'
import { seedDemo } from './seed'

export const mortgage = {
  id: 'mortgage',
  name: { ar: 'مِفتاح', en: 'Miftah' },
  // Loan plans have their own records and methods: nothing here is priced as a quote line.
  lineInput: z.never(),
  price: () => { throw new AppError('not_found', 404) },
  methods: {},
  seedDemo,
} satisfies System<never>
export const methods = mortgageMethods(mortgage as unknown as System)
export type MortgageMethods = typeof methods

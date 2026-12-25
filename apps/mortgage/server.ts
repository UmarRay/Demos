import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { methods, mortgage } from './src/system'

await serve({ system: mortgage as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

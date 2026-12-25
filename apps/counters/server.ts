import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { counters, methods } from './src/system'

await serve({ system: counters as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

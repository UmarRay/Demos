import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { methods, wraps } from './src/system'

await serve({ system: wraps as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

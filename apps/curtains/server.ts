import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { curtains, methods } from './src/system'

await serve({ system: curtains as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

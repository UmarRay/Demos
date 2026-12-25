import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { weddings, methods } from './src/system'

await serve({ system: weddings as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { smarthome, methods } from './src/system'

await serve({ system: smarthome as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

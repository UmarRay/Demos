import { serve } from '@sys/server'
import type { System } from '@sys/core'
import { join } from 'node:path'
import { methods, stands } from './src/system'

await serve({ system: stands as unknown as System, methods, webDir: join(import.meta.dirname, 'dist') })

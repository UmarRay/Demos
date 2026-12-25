import { mount } from '@sys/ui'
// vite.config.ts points this at demo.ts (runs inside the page) or http.ts (talks to the server).
import { transport } from '#transport'
import { smarthomeUi } from './ui'

mount(smarthomeUi, transport())

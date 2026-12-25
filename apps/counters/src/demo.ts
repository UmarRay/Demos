import { MemoryStore, createApi } from '@sys/core'
import type { Transport } from '@sys/ui'
import { counters, methods } from './system'

const DATA = 'marmar-demo-1', SESSION = 'marmar-demo-session'
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* storage may be off or full: the demo still works until reload */ } }

/** The same API as the server, over data kept in this browser only. */
export function transport(): Transport {
  const saved = read(DATA)
  let timer = 0
  const store = new MemoryStore(saved ? JSON.parse(saved) : {}, data => { clearTimeout(timer); timer = window.setTimeout(() => write(DATA, JSON.stringify(data)), 200) })
  if (!saved) store.atomic(() => counters.seedDemo(store, new Date()))
  const api = createApi(methods, store, { demo: true })
  let session = read(SESSION) ?? undefined
  return {
    installed: false,
    async call(name, input) {
      const r = await api(name, structuredClone(input), session)
      if (r.session !== undefined) { session = r.session ?? undefined; write(SESSION, r.session) }
      return structuredClone(r.data)
    },
    reset() { clearTimeout(timer); write(DATA, null); write(SESSION, null); location.hash = 'start'; location.reload() },
  }
}

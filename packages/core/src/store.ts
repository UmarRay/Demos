/**
 * Storage port. Everything is a JSON record in a named collection, and every read
 * of a list is scoped to one company. Adapters: MemoryStore here (tests and the
 * in-browser demo) and SqliteStore in @sys/server.
 */
export interface Rec { id: string; companyId: string }
export interface Store {
  get<T extends Rec>(coll: string, id: string): T | undefined
  list<T extends Rec>(coll: string, companyId: string): T[]
  /** Looks across companies: only for logins, public tokens and slugs. */
  findBy<T extends Rec>(coll: string, field: string, value: string): T | undefined
  all<T extends Rec>(coll: string): T[]
  put<T extends Rec>(coll: string, rec: T): T
  del(coll: string, id: string): void
  /** Runs synchronous work so that all of it is saved, or none of it. */
  atomic<T>(fn: () => T): T
}

type Dump = Record<string, Record<string, Rec>>
export class MemoryStore implements Store {
  constructor(private data: Dump = {}, private onChange?: (d: Dump) => void) {}
  private busy = false
  get<T extends Rec>(coll: string, id: string) {
    const table = this.data[coll]
    return table && Object.hasOwn(table, id) ? (structuredClone(table[id]) as T) : undefined
  }
  all<T extends Rec>(coll: string) { return structuredClone(Object.values(this.data[coll] ?? {})) as T[] }
  list<T extends Rec>(coll: string, companyId: string) { return this.all<T>(coll).filter(r => r.companyId === companyId) }
  findBy<T extends Rec>(coll: string, field: string, value: string) {
    return this.all<T>(coll).find(r => (r as unknown as Record<string, unknown>)[field] === value)
  }
  put<T extends Rec>(coll: string, rec: T) {
    ;(this.data[coll] ??= {})[rec.id] = structuredClone(rec)
    this.changed()
    return rec
  }
  del(coll: string, id: string) { delete this.data[coll]?.[id]; this.changed() }
  atomic<T>(fn: () => T) {
    if (this.busy) return fn()
    const before = structuredClone(this.data)
    this.busy = true
    try {
      const out = fn()
      this.busy = false
      this.changed()
      return out
    } catch (e) {
      this.data = before
      throw e
    } finally { this.busy = false }
  }
  private changed() { if (!this.busy) this.onChange?.(this.data) }
}

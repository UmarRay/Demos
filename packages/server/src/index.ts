import { AppError, DEFAULT_SETTINGS, createApi, hashPassword, randomId, type Company, type Methods, type Rec, type Store, type System, type User } from '@sys/core'
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { dirname, extname, join, normalize, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export class SqliteStore implements Store {
  private db: DatabaseSync
  private depth = 0
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
    this.db = new DatabaseSync(file)
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS records (coll TEXT NOT NULL, id TEXT NOT NULL, company TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (coll, id));
      CREATE INDEX IF NOT EXISTS by_company ON records (coll, company);
      CREATE UNIQUE INDEX IF NOT EXISTS user_email ON records (json_extract(body, '$.email')) WHERE coll = 'users';
      CREATE UNIQUE INDEX IF NOT EXISTS company_slug ON records (json_extract(body, '$.slug')) WHERE coll = 'companies';
      CREATE INDEX IF NOT EXISTS quote_token ON records (json_extract(body, '$.token')) WHERE coll = 'quotes';`)
  }
  private rows<T>(where: string, ...args: string[]) {
    return this.db.prepare(`SELECT body FROM records WHERE ${where} ORDER BY rowid`).all(...args).map(r => JSON.parse(r.body as string) as T)
  }
  get<T extends Rec>(coll: string, id: string) { return this.rows<T>('coll = ? AND id = ?', coll, id)[0] }
  list<T extends Rec>(coll: string, companyId: string) { return this.rows<T>('coll = ? AND company = ?', coll, companyId) }
  all<T extends Rec>(coll: string) { return this.rows<T>('coll = ?', coll) }
  findBy<T extends Rec>(coll: string, field: string, value: string) {
    if (!/^\w+$/.test(field)) throw new Error('bad field')
    // The literal collection name lets SQLite use the partial indexes above.
    const c = { users: "'users'", companies: "'companies'", quotes: "'quotes'" }[coll]
    if (!c) throw new Error(`findBy is not indexed for ${coll}`)
    return this.rows<T>(`coll = ${c} AND json_extract(body, '$.${field}') = ?`, value)[0]
  }
  put<T extends Rec>(coll: string, rec: T) {
    this.db.prepare('INSERT INTO records VALUES (?, ?, ?, ?) ON CONFLICT (coll, id) DO UPDATE SET company = excluded.company, body = excluded.body')
      .run(coll, rec.id, rec.companyId, JSON.stringify(rec))
    return rec
  }
  del(coll: string, id: string) { this.db.prepare('DELETE FROM records WHERE coll = ? AND id = ?').run(coll, id) }
  atomic<T>(fn: () => T) {
    if (this.depth) return fn()
    this.db.exec('BEGIN IMMEDIATE')
    this.depth++
    try { const out = fn(); this.db.exec('COMMIT'); return out } catch (e) { this.db.exec('ROLLBACK'); throw e } finally { this.depth-- }
  }
  close() { this.db.close() }
}

/** First start without demo data: one company and its owner, from the environment. */
async function firstCompany(store: Store, system: System) {
  const { OWNER_EMAIL, OWNER_PASSWORD, COMPANY_SLUG = 'main', PLATFORM_EMAIL, PLATFORM_PASSWORD } = process.env
  if (!OWNER_EMAIL || !OWNER_PASSWORD || OWNER_PASSWORD.length < 8) throw new Error('First start needs OWNER_EMAIL and OWNER_PASSWORD (8 characters or more), or DEMO=1 for sample data.')
  const id = randomId()
  const company: Company = { id, companyId: id, slug: COMPANY_SLUG, name: { ar: 'شركتي', en: 'My company' }, active: true, createdAt: new Date().toISOString(), counters: {}, settings: DEFAULT_SETTINGS }
  const person = async (email: string, password: string, role: User['role'], companyId: string) =>
    ({ id: randomId(), companyId, name: email.split('@')[0], email: email.toLowerCase(), hash: await hashPassword(password), role, active: true, maxDiscountPct: 100 }) satisfies User
  const people = [await person(OWNER_EMAIL, OWNER_PASSWORD, 'owner', id)]
  if (PLATFORM_EMAIL && PLATFORM_PASSWORD) people.push(await person(PLATFORM_EMAIL, PLATFORM_PASSWORD, 'platform', 'platform'))
  store.atomic(() => { store.put('companies', company); for (const p of people) store.put('users', p); system.setup?.(store, company) })
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
}
/** Websites that may show the public site in a frame. The session cookie is SameSite, so nobody is signed in there. */
const EMBED = (process.env.EMBED_ORIGINS ?? '').split(/[\s,]+/).filter(o => /^https:\/\/[a-z0-9.*-]+(:\d+)?$/i.test(o))
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...(!EMBED.length && { 'X-Frame-Options': 'DENY' }),
  'Content-Security-Policy': `default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors ${EMBED.join(' ') || "'none'"}`,
}

/** Counts calls per address in fixed one-minute windows. */
function limiter() {
  let windowStart = 0
  const hits = new Map<string, number>()
  return (key: string, max: number) => {
    if (Date.now() - windowStart > 60_000) { hits.clear(); windowStart = Date.now() }
    const n = (hits.get(key) ?? 0) + 1
    hits.set(key, n)
    return n <= max
  }
}
const LIMITS: Record<string, number> = { 'auth.login': 10, 'site.request': 5, 'site.decide': 10, 'site.message': 10 }

async function readBody(req: IncomingMessage) {
  const parts: Buffer[] = []
  let size = 0
  for await (const p of req as AsyncIterable<Buffer>) {
    if ((size += p.length) > 2_000_000) throw new AppError('too_large', 413)
    parts.push(p)
  }
  try { return JSON.parse(Buffer.concat(parts).toString() || '{}') } catch { throw new AppError('invalid', 422) }
}

export async function serve({ system, methods, webDir }: { system: System; methods: Methods; webDir: string }) {
  const demo = process.env.DEMO === '1'
  const port = Number(process.env.PORT ?? 4100)
  const store = new SqliteStore(process.env.DB_FILE ?? join('data', `${system.id}${demo ? '-demo' : ''}.db`))
  if (!store.all('users').length) demo ? store.atomic(() => system.seedDemo(store, new Date())) : await firstCompany(store, system)
  const call = createApi(methods, store, { demo })
  const allow = limiter()
  const secure = process.env.INSECURE_COOKIES === '1' || demo ? '' : '; Secure'
  const cookie = (v: string, age: number) => `session=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`

  async function api(req: IncomingMessage, res: ServerResponse, name: string) {
    const send = (status: number, body: unknown) => { res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)) }
    try {
      // A JSON body cannot be sent by a plain cross-site form, which together with SameSite stops forged requests.
      if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) throw new AppError('invalid', 415)
      const ip = (process.env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim()) || req.socket.remoteAddress || ''
      if (!allow(`${ip} ${name}`, LIMITS[name] ?? (Object.hasOwn(methods, name) ? methods[name].limit : undefined) ?? 300)) throw new AppError('slow_down', 429)
      const token = /(?:^|;\s*)session=([0-9a-z]+)/.exec(req.headers.cookie ?? '')?.[1]
      const out = await call(name, await readBody(req), token)
      if (out.session !== undefined) res.setHeader('Set-Cookie', out.session ? cookie(out.session, 14 * 86400) : cookie('', 0))
      send(200, { data: out.data })
    } catch (e) {
      if (e instanceof AppError) return send(e.status, { error: e.code, detail: e.detail })
      console.error(name, e)
      send(500, { error: 'server' })
    }
  }
  const server = createServer((req, res) => {
    let path: string
    try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname) } catch { res.writeHead(400).end(); return }
    if (path.startsWith('/api/')) return void api(req, res, path.slice(5))
    const file = normalize(join(webDir, path === '/' ? 'index.html' : path))
    if (!file.startsWith(webDir + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, HEADERS).end(); return }
    res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' })
    createReadStream(file).pipe(res)
  })
  await new Promise<void>(done => server.listen(port, done))
  console.log(`${system.name.en} is running on http://localhost:${port}${demo ? ' with sample data' : ''}`)
  return { server, store }
}

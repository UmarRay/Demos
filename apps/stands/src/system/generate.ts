import type { Text } from '@sys/core'
import type { Catalog, GroupRole, Item, Shape } from './catalog'
import { LOOK_NAMES, m } from './engine'
import { LOOKS, type Brief, type Design, type Look } from './input'
import { layout } from './layout'

/*
 * The built-in idea generator. It follows fixed rules over the company's own catalog, so every idea can be
 * drawn, checked and priced. It is not artificial intelligence; provider.ts is where such a service connects.
 */
const T = (ar: string, en: string): Text => ({ ar, en })
const usable = (i: Item) => i.active
export const areaM2 = (b: Pick<Design, 'width' | 'depth'>) => (b.width * b.depth) / 1e6

/** Fills required choices, preferring the look asked for in each part. */
function options(cat: Catalog, tags: Partial<Record<GroupRole, string>>): Design['options'] {
  return Object.fromEntries(cat.options.flatMap(g => {
    const c = g.choices.find(x => x.tag && x.tag === tags[g.role]) ?? (g.required ? g.choices[0] : undefined)
    return c ? [[g.id, c.id]] : []
  }))
}

/** Pieces for what the brief asks, as many as suit the floor. */
function wanted(cat: Catalog, b: Brief, n: number): Design['items'] {
  const area = areaM2(b)
  const list = new Map<string, number>()
  const put = (shapes: Shape[], qty: number) => {
    for (const shape of shapes) {
      const fits = cat.items.filter(i => i.shape === shape && usable(i) && i.h <= b.height && i.w * i.d < area * 1e6 * 0.35)
      if (!fits.length || qty < 1) continue
      const item = fits[n % fits.length]
      list.set(item.id, (list.get(item.id) ?? 0) + qty)
      return
    }
  }
  const need = (x: Brief['needs'][number]) => b.needs.includes(x)
  if (need('reception') || b.goals.includes('leads')) put(['reception', 'podium'], 1)
  if (need('meeting') || b.goals.includes('meetings')) put(area >= 20 ? ['meeting', 'table'] : ['table'], 1)
  if (need('storage')) put(['storage'], 1)
  if (need('screens') || b.goals.includes('launch')) put(['screen'], 1 + Math.floor(area / 45))
  if (need('products') || b.goals.includes('sales')) put(n % 2 ? ['vitrine', 'podium'] : ['podium', 'vitrine'], Math.min(6, 1 + Math.floor(area / 16)))
  if (need('hospitality')) put(['bar', 'table'], 1)
  if (need('lounge')) put(['lounge', 'table'], area >= 50 ? 2 : 1)
  if (b.staff > 4 && area >= 24) put(['table'], 1)
  if (b.goals.includes('awareness')) put(['lightbox'], 1)
  put(['plant'], Math.min(4, Math.floor(area / 18)))
  return [...list].map(([id, qty]) => ({ id, qty }))
}

/** Swaps what does not fit for a smaller piece of the same kind, or takes it out, so an idea never starts with a problem. */
export function trim(cat: Catalog, d: Design): Design {
  const { missing } = layout(cat, d)
  if (!missing.length) return d
  for (const { itemId } of missing) {
    const big = cat.items.find(i => i.id === itemId)!
    const small = cat.items.filter(i => i.shape === big.shape && usable(i) && i.w * i.d < big.w * big.d && !d.items.some(x => x.id === i.id)).sort((a, b) => b.w * b.d - a.w * a.d)[0]
    if (small) return trim(cat, { ...d, items: d.items.map(i => (i.id === itemId ? { ...i, id: small.id } : i)) })
  }
  const less = new Map(missing.map(x => [x.itemId, x.count]))
  return { ...d, items: d.items.flatMap(i => { const qty = i.qty - (less.get(i.id) ?? 0); return qty > 0 ? [{ ...i, qty }] : [] }) }
}

const STYLE: Record<Look, { finish: string; floor: string; light: string }> = {
  arch: { finish: 'paint', floor: 'carpet', light: 'soft' }, portal: { finish: 'metal', floor: 'gloss', light: 'bright' }, slat: { finish: 'timber', floor: 'wood', light: 'soft' },
  curve: { finish: 'fabric', floor: 'carpet', light: 'bright' }, block: { finish: 'paint', floor: 'gloss', light: 'drama' },
}
/** start: how many ideas exist already, so that the next ones differ. */
export function conceive(cat: Catalog, b: Brief, count: number, start = 0): Design[] {
  const build = cat.builds.find(x => x.id === b.buildId) ?? cat.builds.find(x => x.active && b.height <= x.maxH) ?? cat.builds.find(x => x.active)
  return Array.from({ length: count }, (_, k) => {
    const n = start + k
    const look = LOOKS[n % LOOKS.length]
    const round = Math.floor(n / LOOKS.length)
    const swap = round % 2 === 1
    return trim(cat, {
      width: b.width, depth: b.depth, height: Math.max(2000, build ? Math.min(b.height, build.maxH) : b.height), sides: b.sides, buildId: build?.id ?? '', look, plan: (n + round) % 4,
      // On a corner stand, mirroring would open the wrong side.
      flip: b.sides !== 'corner' && n % 2 === 1, brand: b.brand, logo: b.logo, main: swap ? b.accent : b.main, accent: swap ? b.main : b.accent,
      items: wanted(cat, b, n), options: options(cat, STYLE[look]),
    })
  })
}

export const emptyBrief = (): Brief => ({
  event: '', venue: '', from: '', to: '', handover: '', due: '', width: 6000, depth: 4000, height: 3000, sides: 'corner', buildId: '', brand: '', logo: '', main: '#1f45c4', accent: '#c8ee4e',
  goals: ['leads'], needs: ['reception', 'screens', 'products', 'storage'], deliverables: ['views', 'plan'], audience: '', staff: 3, budget: 0, notes: '',
})
export const defaultDesign = (cat: Catalog, over: Partial<Brief> = {}): Design => conceive(cat, { ...emptyBrief(), ...over }, 1)[0]

// ---------- changes by words ----------
const plain = (s: string) => s.toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
const COLORS: [RegExp, string, Text][] = [
  [/كحلي|navy/, '#1d2b4f', T('كحلي', 'navy')], [/ازرق|زرقا|\bblue/, '#1f5fd0', T('أزرق', 'blue')], [/اخضر|خضرا|\bgreen/, '#1f7a4d', T('أخضر', 'green')], [/احمر|حمرا|\bred\b/, '#c62f2f', T('أحمر', 'red')],
  [/برتقالي|orange/, '#e0701c', T('برتقالي', 'orange')], [/اصفر|صفرا|yellow/, '#efc02c', T('أصفر', 'yellow')], [/بنفسجي|purple|violet/, '#6b3fa0', T('بنفسجي', 'purple')], [/زهري|وردي|\bpink/, '#d9648f', T('زهري', 'pink')],
  [/تركواز|turquoise|\bteal/, '#1b8f93', T('تركواز', 'teal')], [/ذهبي|\bgold/, '#b98d2f', T('ذهبي', 'gold')], [/بيج|beige/, '#d8c7a6', T('بيج', 'beige')], [/رمادي|gr[ae]y/, '#7d828a', T('رمادي', 'grey')],
  [/اسود|سودا|\bblack/, '#1e1f22', T('أسود', 'black')], [/ابيض|بيضا|\bwhite/, '#f3f3f0', T('أبيض', 'white')],
]
const LOOK_WORDS: [RegExp, Look][] = [[/اقواس|قوس|\barch/, 'arch'], [/بوابه|اطار|portal|\bframe/, 'portal'], [/شرايح|شرائح|\bslat/, 'slat'], [/منحني|دائري|مدور|curv|\bround/, 'curve'], [/كتل|مكعب|برج|\bblock|\bcube|\btower/, 'block']]
const SHAPE_WORDS: [RegExp, Shape][] = [
  [/اجتماع|meeting/, 'meeting'], [/مخزن|تخزين|storage/, 'storage'], [/استقبال|كاونتر|reception|\bcounter/, 'reception'], [/ضيافه|قهوه|(^|\s)(ال)?بار($|\s)|\bbar\b|coffee/, 'bar'], [/شاش|\bscreen|\btv\b/, 'screen'], [/رفوف|(^|\s)(ال)?رف($|\s)|shel(f|ves)/, 'shelf'],
  [/لوحه|لوحات|lightbox|light box/, 'lightbox'], [/فيترين|\bvitrine|showcase/, 'vitrine'], [/منصه|منصات|بوديوم|podium|plinth/, 'podium'], [/طاول|\btable/, 'table'], [/كنب|صوف|جلسه|lounge|\bsofa/, 'lounge'], [/نبات|نبت|زرع|شجر|\bplant/, 'plant'],
]
const REMOVE = /شيل|احذف|بلا |بدون|قلل|نقص|remove|without|delete|fewer|\bless/
const ADD = /ضيف|زيد|حط|بدي|بدنا|اضف|\badd|\bmore|\bput|\bwant|\bneed|include/
const VERBS = 'خلي|ضيف|زيد|شيل|حط|ارفع|نزل|وطي|كبر|قلل|اقلب|اعكس|غير|بدي|بدنا|اضف|احذف|وزع|الارض|الاضاء|الضو'
const NUMBER_WORDS: [RegExp, number][] = [[/تلات|ثلاث|\bthree/, 3], [/اربع|\bfour/, 4], [/(شاشت|طاولت|منصت|لوحت|نبتت|كنبت)ين|\btwo|تنتين|اتنين/, 2]]

export interface Refined { design: Design; changes: Text[]; refused: Text[] }
/** Reads a typed change in Arabic or English. Anything it does not know is left alone, never guessed. */
export function refine(cat: Catalog, from: Design, text: string): Refined {
  let d = structuredClone(from)
  const changes: Text[] = [], refused: Text[] = []
  const setTag = (role: GroupRole, tag: string) => {
    for (const g of cat.options) if (g.role === role) {
      const c = g.choices.find(x => x.tag === tag)
      if (!c || d.options[g.id] === c.id) continue
      d.options = { ...d.options, [g.id]: c.id }
      changes.push(T(`${g.name.ar}: ${c.name.ar}`, `${g.name.en}: ${c.name.en}`))
      return
    }
  }
  const clauses = plain(text).split(new RegExp(`[،,;؛\\n]|\\.(?!\\d)|\\sand\\s|\\sthen\\s|\\sثم\\s|\\sو(?=(?:${VERBS}))`)).map(x => x.trim()).filter(Boolean)
  for (const c of clauses) {
    const floor = /ارض|سجاد|موكيت|floor|carpet/.test(c)
    const light = /اضاء|ضو|انار|\blight(s|ing)?\b/.test(c) && !/light ?box/.test(c)
    // ---------- light, floor, finish ----------
    if (/درام|سينما|dramatic|moody|spotlight/.test(c)) setTag('light', 'drama')
    else if (light && /داف|ناعم|هادي|warm|soft/.test(c)) setTag('light', 'soft')
    else if (light && /قوي|ساطع|زيد|اكتر|bright|more|strong/.test(c)) setTag('light', 'bright')
    const wood = /خشب|\bwood|timber/.test(c), gloss = /لماع|لامع|gloss|shiny/.test(c)
    if (floor) setTag('floor', wood ? 'wood' : gloss ? 'gloss' : /سجاد|موكيت|carpet/.test(c) ? 'carpet' : '')
    else if (wood) setTag('finish', 'timber')
    else if (/قماش|fabric/.test(c)) setTag('finish', 'fabric')
    else if (/معدن|حديد|\bmetal|\bsteel/.test(c)) setTag('finish', 'metal')
    else if (/دهان|\bpaint/.test(c)) setTag('finish', 'paint')
    // ---------- colour ----------
    const color = !light && !floor && COLORS.find(([re]) => re.test(c))
    if (color) {
      const second = /ثانوي|تاني|لمسات|تفاصيل|accent|second|detail/.test(c)
      if (d[second ? 'accent' : 'main'] !== color[1]) {
        d[second ? 'accent' : 'main'] = color[1]
        changes.push(second ? T(`اللون التاني: ${color[2].ar}`, `Second colour: ${color[2].en}`) : T(`اللون الأساسي: ${color[2].ar}`, `Main colour: ${color[2].en}`))
      }
    }
    // ---------- form ----------
    const look = LOOK_WORDS.find(([re]) => re.test(c))
    if (look && d.look !== look[1]) { d.look = look[1]; changes.push(T(`الطابع: ${LOOK_NAMES[look[1]].ar}`, `Style: ${LOOK_NAMES[look[1]].en}`)) }
    if (/اقلب|اعكس|mirror|\bflip/.test(c)) { d = { ...d, flip: !d.flip }; changes.push(T('انقلب المخطط يمين وشمال', 'Plan mirrored')) }
    else if (/وزع|توزيع|ترتيب|rearrange|arrangement|layout/.test(c)) { d = { ...d, plan: (d.plan + 1) % 4 }; changes.push(T('توزيع جديد للقطع', 'New arrangement')) }
    if (/ارتفاع|ارفع|اعلي|وطي|اوطي|height|higher|taller|lower/.test(c)) {
      const typed = /(\d+(?:[.,]\d+)?)\s*(?:م|متر|m\b|metre|meter)?/.exec(c)
      const max = cat.builds.find(b => b.id === d.buildId)?.maxH ?? 4000
      const down = /وطي|اوطي|نزل|lower/.test(c)
      const want = typed ? Math.round(Number(typed[1].replace(',', '.')) * 1000) : d.height + (down ? -500 : 500)
      if (want > max || want < 2000) refused.push(T(`الارتفاع لازم يكون بين 2 و${m(max)} م لهالبناء`, `This build needs a height of 2 to ${m(max)} m`))
      else if (want !== d.height) { d = { ...d, height: want }; changes.push(T(`الارتفاع ${m(want)} م`, `Height ${m(want)} m`)) }
    }
    // ---------- pieces ----------
    const shape = SHAPE_WORDS.find(([re]) => re.test(c))?.[1]
    const remove = REMOVE.test(c)
    if (shape && (remove || ADD.test(c))) {
      const have = d.items.find(i => cat.items.find(x => x.id === i.id)?.shape === shape)
      if (remove) {
        if (!have) continue
        const name = cat.items.find(x => x.id === have.id)!.name
        const one = have.qty > 1 && /وحده|واحد|قلل|نقص|\bone\b|fewer|less/.test(c)
        d = { ...d, items: d.items.flatMap(i => (i !== have ? [i] : one ? [{ ...i, qty: i.qty - 1 }] : [])) }
        changes.push(T(`${one ? 'نقص' : 'انشال'}: ${name.ar}`, `Removed: ${name.en}${one ? ' ×1' : ''}`))
      } else {
        const item = cat.items.find(x => x.id === have?.id) ?? cat.items.find(x => x.shape === shape && usable(x) && x.h <= d.height)
        if (!item) { refused.push(T('هالقطعة مو بالكتالوج', 'That piece is not in the catalog')); continue }
        const digit = /\b([1-9])\b/.exec(c)
        const qty = digit ? Number(digit[1]) : NUMBER_WORDS.find(([re]) => re.test(c))?.[1] ?? 1
        const next = { ...d, items: have ? d.items.map(i => (i === have ? { ...i, qty: i.qty + qty } : i)) : [...d.items, { id: item.id, qty }] }
        const total = next.items.reduce((n, i) => n + i.qty, 0)
        if (total > 60 || layout(cat, next).missing.length) refused.push(T(`ما في مكان لـ ${item.name.ar}${qty > 1 ? ` ×${qty}` : ''}`, `No room for ${item.name.en}${qty > 1 ? ` ×${qty}` : ''}`))
        else { d = next; changes.push(T(`انضاف: ${item.name.ar}${qty > 1 ? ` ×${qty}` : ''}`, `Added: ${item.name.en}${qty > 1 ? ` ×${qty}` : ''}`)) }
      }
    }
  }
  return { design: d, changes, refused }
}

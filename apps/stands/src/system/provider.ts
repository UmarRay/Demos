import type { Catalog } from './catalog'
import { LOOK_NAMES, SIDE_NAMES, m, tagOf } from './engine'
import { conceive, refine, type Refined } from './generate'
import type { Brief, Design } from './input'

/**
 * Where an artificial intelligence service connects. ideas and refine must return designs, not pictures,
 * so that whatever a service proposes can still be drawn, checked for space and priced.
 * photo turns one drawn view into a realistic picture; leave it out and the screens say it is not connected.
 * To connect one, write these functions around the service, read its key from the environment
 * (never from the browser) and pass the result to standMethods in index.ts.
 */
export interface DesignProvider {
  name: string
  /** False for fixed rules. The screens tell people which of the two made an idea. */
  ai: boolean
  ideas(cat: Catalog, brief: Brief, count: number, start: number): Promise<Design[]>
  refine(cat: Catalog, from: Design, text: string): Promise<Refined>
  /** guide: a picture of the drawn view. Returns a PNG, JPEG or WebP data URL. */
  photo?(input: { prompt: string; guide: string }): Promise<string>
}
export const builtIn: DesignProvider = {
  name: 'rules', ai: false,
  ideas: async (cat, brief, count, start) => conceive(cat, brief, count, start),
  refine: async (cat, from, text) => refine(cat, from, text),
}

/** The design in words, for a picture service. */
export function describe(cat: Catalog, d: Design) {
  const pieces = d.items.map(i => `${i.qty} ${cat.items.find(x => x.id === i.id)?.name.en ?? ''}`).join(', ')
  return `Photograph of an exhibition stand in a trade show hall. ${m(d.width)} m wide, ${m(d.depth)} m deep, ${m(d.height)} m high, ${SIDE_NAMES[d.sides].en}. `
    + `Architectural style: ${LOOK_NAMES[d.look].en}. Wall finish: ${tagOf(cat, d, 'finish')}. Floor: ${tagOf(cat, d, 'floor')}. Lighting: ${tagOf(cat, d, 'light')}. `
    + `Main colour ${d.main}, second colour ${d.accent}. Sign text: "${d.brand}". On the stand: ${pieces}. Keep the layout of the guide picture exactly.`
}

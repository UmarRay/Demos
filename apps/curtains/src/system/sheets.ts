/** Finds width × height price tables inside rows of text read from Excel, CSV or PDF. */
export interface FoundTable { title: string; across: number[]; down: number[]; cells: (number | null)[][] }

const EASTERN = '٠١٢٣٤٥٦٧٨٩'
/** Reads "1,250.50", "$ 90", "120 cm" and Arabic digits. Returns null for anything that is not one number. */
export function readNumber(raw: string | undefined): number | null {
  if (!raw) return null
  let t = raw.trim().replace(/[٠-٩]/g, d => String(EASTERN.indexOf(d))).replace(/٫/g, '.').replace(/٬/g, ',')
  t = t.replace(/^(usd|eur|gbp|aed|sar|jod|[$€£])\s*/i, '').replace(/\s*(usd|eur|gbp|aed|sar|jod|cm|mm|m|in|سم|مم|[$€£"])$/i, '').replace(/\s/g, '')
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '')
  else if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null
}
const rising = (a: number[]) => a.length >= 2 && a.every((n, i) => n > 0 && (i === 0 || n > a[i - 1]))

export function findTables(rows: string[][]): FoundTable[] {
  const found: FoundTable[] = []
  let title = ''
  for (let r = 0; r < rows.length; r++) {
    // A header is a run of rising numbers, and the cell before it is the corner above the other axis.
    const head = headerIn(rows[r])
    if (head) {
      const down: number[] = [], cells: (number | null)[][] = []
      let q = r + 1
      for (; q < rows.length; q++) {
        const size = readNumber(rows[q][head.start - 1])
        const line = head.values.map((_, c) => readNumber(rows[q][head.start + c]))
        if (size === null || (down.length && size <= down[down.length - 1]) || line.every(x => x === null)) break
        down.push(size); cells.push(line)
      }
      if (down.length >= 2) {
        found.push({ title, across: head.values, down, cells })
        title = ''
        r = q - 1
        continue
      }
    }
    const words = rows[r].filter(c => c?.trim() && readNumber(c) === null)
    if (words.length) title = words[0].trim()
  }
  return found
}
function headerIn(row: string[]) {
  for (let start = 1; start < row.length; start++) {
    const values: number[] = []
    for (let c = start; c < row.length; c++) { const n = readNumber(row[c]); if (n === null) break; values.push(n) }
    // The corner must not be a number itself, or a price row would pass as a header.
    if (rising(values) && readNumber(row[start - 1]) === null) return { start, values }
  }
  return null
}
export const transpose = (t: FoundTable): FoundTable => ({ ...t, across: t.down, down: t.across, cells: t.across.map((_, c) => t.cells.map(row => row[c])) })

/** Sizes in a sheet rarely name their unit; the largest one gives it away. */
export function guessUnit(t: FoundTable): 'cm' | 'mm' | 'm' | 'in' {
  const top = Math.max(...t.across, ...t.down)
  return top <= 12 ? 'm' : top > 900 ? 'mm' : Math.max(...t.across) <= 144 && t.across.every(n => n % 6 === 0) && t.across.some(n => n % 10 !== 0) ? 'in' : 'cm'
}

export function parseCsv(src: string): string[][] {
  const first = src.slice(0, src.indexOf('\n') + 1 || undefined)
  const sep = first.includes('\t') ? '\t' : (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  const text = src.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && !cell) quoted = true
    else if (c === sep) { rows.at(-1)!.push(cell); cell = '' }
    else if (c === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]) }
    else cell += c
  }
  rows.at(-1)!.push(cell)
  return rows
}

import { strFromU8, unzipSync } from 'fflate'
import { parseCsv, readNumber } from '../system/sheets'

export interface ReadFile { kind: 'rows' | 'image'; rows: string[][]; image?: string }
const MAX_FILE = 15_000_000

/** Turns a price sheet into rows of text. Photos come back as a picture to copy from. */
export async function readSheet(file: File): Promise<ReadFile> {
  if (file.size > MAX_FILE) throw new Error('too_big')
  const name = file.name.toLowerCase()
  if (/\.(csv|tsv|txt)$/.test(name)) return { kind: 'rows', rows: parseCsv(await file.text()) }
  if (name.endsWith('.xlsx')) return { kind: 'rows', rows: readXlsx(new Uint8Array(await file.arrayBuffer())) }
  if (name.endsWith('.pdf')) return { kind: 'rows', rows: await readPdf(await file.arrayBuffer()) }
  if (/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return { kind: 'image', rows: [], image: URL.createObjectURL(file) }
  throw new Error('kind')
}

const column = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
export function readXlsx(data: Uint8Array): string[][] {
  const zip = unzipSync(data, { filter: f => /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name) && f.originalSize < 60_000_000 })
  const xml = (path: string) => (zip[path] ? new DOMParser().parseFromString(strFromU8(zip[path]), 'text/xml') : null)
  const all = (n: Document | Element, tag: string) => [...n.getElementsByTagNameNS('*', tag)]
  const shared = (d => (d ? all(d, 'si').map(si => all(si, 't').map(t => t.textContent).join('')) : []))(xml('xl/sharedStrings.xml'))
  const rows: string[][] = []
  for (const path of Object.keys(zip).filter(p => p.includes('worksheets')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    for (const r of all(xml(path)!, 'row').slice(0, 5000)) {
      const row: string[] = []
      for (const c of all(r, 'c')) {
        const at = column(c.getAttribute('r') ?? '') // a sheet may leave out the reference
        const type = c.getAttribute('t')
        const v = type === 'inlineStr' ? all(c, 't').map(t => t.textContent).join('') : all(c, 'v')[0]?.textContent ?? ''
        const i = at >= 0 ? at : row.length
        if (i < 500) row[i] = type === 's' ? shared[Number(v)] ?? '' : v
      }
      rows.push(Array.from(row, x => x ?? ''))
    }
    rows.push([])
  }
  return rows
}

interface Piece { x: number; end: number; y: number; text: string }
/** Rebuilds table rows from the positions of words on a page. */
export function layOut(pieces: Piece[]): string[][] {
  const lines: Piece[][] = []
  for (const p of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.at(-1)
    if (line && Math.abs(line[0].y - p.y) < 4) line.push(p)
    else lines.push([p])
  }
  const cells = lines.map(line => line.sort((a, b) => a.x - b.x).reduce<Piece[]>((out, p) => {
    const last = out.at(-1)
    if (last && p.x - last.end < 3) { last.text += (p.x - last.end > 0.8 ? ' ' : '') + p.text; last.end = p.end } else out.push({ ...p })
    return out
  }, []))
  // A line of words after numbers starts a new table with its own columns.
  const blocks: Piece[][][] = [[]]
  for (const line of cells) {
    const words = line.every(c => readNumber(c.text) === null)
    if (words && blocks.at(-1)!.some(l => l.some(c => readNumber(c.text) !== null))) blocks.push([])
    blocks.at(-1)!.push(line)
  }
  return blocks.flatMap(block => {
    const widest = block.reduce((a, b) => (b.length > a.length ? b : a), [])
    const mid = widest.map(c => (c.x + c.end) / 2)
    return [...block.map(line => {
      const row = mid.map(() => '')
      for (const c of line) {
        const m = (c.x + c.end) / 2
        const i = mid.reduce((best, x, n) => (Math.abs(x - m) < Math.abs(mid[best] - m) ? n : best), 0)
        row[i] = row[i] ? `${row[i]} ${c.text}` : c.text
      }
      return row
    }), []]
  })
}
async function readPdf(data: ArrayBuffer) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(worker.default, document.baseURI).href
  const task = pdfjs.getDocument({ data })
  try {
    const pdf = await task.promise
    const rows: string[][] = []
    for (let n = 1; n <= Math.min(pdf.numPages, 60); n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent()
      rows.push(...layOut(items.flatMap(i => ('str' in i && i.str.trim() ? [{ x: i.transform[4], end: i.transform[4] + i.width, y: i.transform[5], text: i.str.trim() }] : []))))
    }
    return rows
  } finally { await task.destroy() }
}

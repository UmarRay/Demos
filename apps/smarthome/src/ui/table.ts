/** Splits CSV or text copied from a spreadsheet into cells. Handles quoted cells with separators and line breaks inside. */
export function parseTable(text: string): string[][] {
  const first = text.split('\n', 1)[0]
  const count = (c: string) => first.split(c).length
  const sep = ['\t', ';', ','].reduce((a, b) => (count(b) > count(a) ? b : a))
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
    else if (c === '"' && !cell) quoted = true
    else if (c === sep || c === '\n') { rows.at(-1)!.push(cell.trim()); cell = ''; if (c === '\n') rows.push([]) }
    else if (c !== '\r' && c !== '\uFEFF') cell += c
  }
  rows.at(-1)!.push(cell.trim())
  return rows.filter(r => r.some(Boolean))
}

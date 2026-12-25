/** One spreadsheet cell. A leading quote stops a name that starts with = or + from running as a formula. */
const cell = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) && !/^\+?[\d ()-]+$/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"` }
export const toCsv = (rows: unknown[][]) => `\uFEFF${rows.map(r => r.map(cell).join(',')).join('\r\n')}`
export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

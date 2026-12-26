/**
 * CSV export helper. Builds RFC-4180-ish CSV from typed columns and triggers
 * a browser download. Used by every DataTable's "Export CSV" button.
 */

export interface CsvColumn<T> {
  /** CSV header cell. */
  header: string
  /** Raw value for the cell; null/undefined render as an empty cell. */
  value: (row: T) => string | number | boolean | null | undefined
}

function escapeCell(raw: string | number | boolean | null | undefined): string {
  if (raw == null) return ''
  const value = String(raw)
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const lines = [columns.map((column) => escapeCell(column.header)).join(',')]
  for (const row of rows) {
    lines.push(columns.map((column) => escapeCell(column.value(row))).join(','))
  }
  return lines.join('\r\n')
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([`\uFEFF${csv}`], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

import { afterEach, describe, expect, it, vi } from 'vitest'

import { downloadCsv, toCsv } from './csv'

interface Row {
  name: string
  score: number
  note: string | null
}

const columns = [
  { header: 'Name', value: (row: Row) => row.name },
  { header: 'Score', value: (row: Row) => row.score },
  { header: 'Note', value: (row: Row) => row.note },
]

describe('toCsv', () => {
  it('renders a header row followed by data rows', () => {
    const csv = toCsv(columns, [
      { name: 'Aarav', score: 10, note: null },
      { name: 'Beena', score: 20, note: 'captain' },
    ])
    expect(csv).toBe(
      ['Name,Score,Note', 'Aarav,10,', 'Beena,20,captain'].join('\r\n'),
    )
  })

  it('escapes cells containing commas, quotes or newlines', () => {
    const col = [{ header: 'Val', value: (row: { v: string }) => row.v }]
    expect(toCsv(col, [{ v: 'a,b' }])).toBe('Val\r\n"a,b"')
    expect(toCsv(col, [{ v: 'say "hi"' }])).toBe('Val\r\n"say ""hi"""')
    expect(toCsv(col, [{ v: 'line1\nline2' }])).toBe('Val\r\n"line1\nline2"')
  })

  it('renders null and undefined as empty cells', () => {
    const col = [{ header: 'X', value: (row: { x?: null }) => row.x }]
    expect(toCsv(col, [{ x: null }, {}])).toBe('X\r\n\r\n')
  })

  it('handles an empty row set', () => {
    expect(toCsv(columns, [])).toBe('Name,Score,Note')
  })
})

describe('downloadCsv', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a BOM-prefixed blob, clicks an anchor and revokes the URL', async () => {
    let capturedBlob: Blob | undefined
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob
      return 'blob:demo'
    })
    const revokeObjectURL = vi.fn()
    URL.createObjectURL =
      createObjectURL as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL =
      revokeObjectURL as unknown as typeof URL.revokeObjectURL

    let capturedDownload: string | undefined
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      capturedDownload = this.download
    })

    downloadCsv('report', 'Name,Score\r\nAarav,10')

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(capturedBlob?.type).toBe('text/csv;charset=utf-8;')
    // A UTF-8 BOM (EF BB BF) is prepended so Excel detects the encoding.
    const bytes = new Uint8Array(await capturedBlob!.arrayBuffer())
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf])
    expect(capturedDownload).toBe('report.csv')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:demo')
  })

  it('does not double-append the .csv extension', () => {
    URL.createObjectURL = vi.fn(
      () => 'blob:x',
    ) as unknown as typeof URL.createObjectURL
    URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL
    let capturedDownload: string | undefined
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      capturedDownload = this.download
    })

    downloadCsv('report.csv', 'a,b')
    expect(capturedDownload).toBe('report.csv')
  })
})

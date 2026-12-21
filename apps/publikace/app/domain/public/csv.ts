/**
 * A CSV file as Google Sheets downloads it (RFC 4180): commas, a cell with a comma, a quote or a
 * line break in quotes, a quote inside it doubled. Under `public/`, since the import reads the
 * chosen file in the browser too.
 */

/**
 * The rows of the file with their cells as they stand, `null` for a text that is not CSV: a quote
 * never closed, or one in the middle of a cell. A row's index is its number in the sheet less one,
 * however many lines its cells take.
 */
export function parseCsv(text: string): string[][] | null {
  let source = text.startsWith('\uFEFF') ? text.slice(1) : text
  let rows: string[][] = []
  let row: string[] = []
  let position = 0

  while (position < source.length) {
    let cell: string
    if (source[position] === '"') {
      let end = closingQuote(source, position + 1)
      if (end === -1) return null
      cell = source.slice(position + 1, end).replaceAll('""', '"')
      position = end + 1
    } else {
      let end = position
      while (end < source.length && !',\r\n'.includes(source[end] ?? '')) end += 1
      cell = source.slice(position, end)
      if (cell.includes('"')) return null
      position = end
    }
    row.push(cell)

    let next = source[position]
    if (next === ',') {
      position += 1
      /* A comma at the very end opens one more, empty cell. */
      if (position === source.length) row.push('')
      else continue
    } else if (next === '\r' || next === '\n') {
      position += source.startsWith('\r\n', position) ? 2 : 1
    } else if (next !== undefined) return null

    rows.push(row)
    row = []
  }
  return rows
}

/** Where the quoted cell opened before `from` ends, `-1` when it never does. */
function closingQuote(source: string, from: number): number {
  let end = source.indexOf('"', from)
  while (end !== -1 && source[end + 1] === '"') end = source.indexOf('"', end + 2)
  return end
}

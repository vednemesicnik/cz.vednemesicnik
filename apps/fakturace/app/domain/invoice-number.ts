/**
 * Document numbering, for both series this app issues.
 *
 * | Document                 | Format        | Example       |
 * |--------------------------|---------------|---------------|
 * | Invoice                  | `YYYYNNNN`    | `20260015`    |
 * | Corrective tax document  | `ODDYYYYNNNN` | `ODD20260003` |
 *
 * An invoice taken over from the spreadsheet keeps the number it was issued under, `YYYYNNN`
 * (`2026015`). It stands in the same series, so it is read and counted here, and the app itself
 * never writes one.
 *
 * An invoice number doubles as the variable symbol, which is what makes matching a
 * bank payment a plain equality check. That is also why the invoice series is
 * purely numeric: a variable symbol is at most ten digits and carries no letters.
 * A corrective document's number is not a symbol at all — one that raises the invoice
 * is paid under the invoice's number (`variableSymbol` in `invoice.ts`) — so it can
 * afford a prefix, and having one makes it impossible to mistake for an invoice
 * anywhere the two are written down together.
 *
 * ## Why this is not a port of `next-invoice-number.gs`
 *
 * The Apps Script version derives the next number as *the highest number currently
 * in the sheet, plus one*. It chose that over a stored counter for a good reason —
 * a counter drifts the moment somebody edits the sheet by hand — but it leaves one
 * hole open: **delete the highest row and its number is handed out again.** Two
 * different documents then carry the same number over time, which for a tax document
 * is a defect, not an inconvenience.
 *
 * So the sequence is a stored **high-water mark that never decreases**, and the
 * data is used only to push it *up*:
 *
 *     highWaterMark(series, year) = max(stored, highest number present in the data)
 *
 * That keeps the Apps Script version's resistance to a hand-added row, and closes
 * the deletion hole as well. A gap in the sequence is a legitimate state — an
 * auditor may ask about it, and the answer is "that document was removed", not
 * "the numbering is broken". Nothing may ever close a gap by reusing its number.
 *
 * ## Why the ledger is flat
 *
 * `ReadonlyMap<LedgerKey, number>` with a composed `series:year` key rather than a
 * map of maps, because that is the shape storage wants: one row per series per year,
 * with a mark on it. Nesting would have to be flattened on the way out and rebuilt
 * on the way in, for no gain in here.
 */

/** The two independent sequences. Each restarts at 0001 every January. */
export type DocumentSeries = 'correction' | 'invoice'

/** Four sequence digits as the app writes them, or the three of the spreadsheet. */
const INVOICE_PATTERN = /^(\d{4})(\d{3,4})$/

const CORRECTION_PREFIX = 'ODD'

const CORRECTION_PATTERN = /^ODD(\d{4})(\d{4})$/

const SEQUENCE_DIGITS = 4

/** 9999 documents of one kind in one year. Reaching this is a real limit. */
export const MAX_SEQUENCE_PER_YEAR = 9999

/** A parsed document number. */
export type ParsedDocumentNumber = {
  sequence: number
  series: DocumentSeries
  year: number
}

/** `series:year`, the ledger's key. Built only by `ledgerKey`. */
export type LedgerKey = string & { readonly __ledgerKey: unique symbol }

export function ledgerKey(series: DocumentSeries, year: number): LedgerKey {
  return `${series}:${year}` as LedgerKey
}

/**
 * Series and year → highest sequence ever allocated for it.
 *
 * Immutable: every operation returns a new ledger. The mutable copy and the
 * serialised access around it belong to the repository, which is the only thing
 * that knows how to persist them.
 */
export type NumberLedger = ReadonlyMap<LedgerKey, number>

/** Builds a document number from its parts. */
export function formatDocumentNumber(
  series: DocumentSeries,
  year: number,
  sequence: number,
): string {
  let digits = `${String(year).padStart(4, '0')}${String(sequence).padStart(SEQUENCE_DIGITS, '0')}`
  return series === 'correction' ? `${CORRECTION_PREFIX}${digits}` : digits
}

/**
 * Parses a number of either series, or `null` when the value is neither.
 *
 * The corrective pattern is tried first: `ODD20260003` would otherwise fall through
 * to the invoice pattern's digits and be read as an invoice.
 */
export function parseDocumentNumber(value: string): ParsedDocumentNumber | null {
  let trimmed = String(value ?? '').trim()

  let correction = CORRECTION_PATTERN.exec(trimmed)
  if (correction !== null) {
    return { sequence: Number(correction[2]), series: 'correction', year: Number(correction[1]) }
  }

  let invoice = INVOICE_PATTERN.exec(trimmed)
  if (invoice === null) return null

  return { sequence: Number(invoice[2]), series: 'invoice', year: Number(invoice[1]) }
}

/**
 * The order of the series, lowest first: by year and by sequence.
 *
 * Not the order of the strings, which puts the spreadsheet's `2027004` after the `20270005` that
 * followed it. Two numbers of different series, or a value that is no number, keep that one.
 */
export function compareDocumentNumbers(left: string, right: string): number {
  let first = parseDocumentNumber(left)
  let second = parseDocumentNumber(right)
  if (first === null || second === null || first.series !== second.series) {
    return left.localeCompare(right)
  }
  return first.year - second.year || first.sequence - second.sequence
}

/** An empty ledger, or one restored from persisted entries. */
export function createNumberLedger(entries: Iterable<[LedgerKey, number]> = []): NumberLedger {
  return new Map(entries)
}

/**
 * Raises the ledger so that no number in `existingNumbers` could ever be allocated
 * again. Only ever moves a mark **up**.
 *
 * Run this whenever the ledger and the data might disagree — on load, and after
 * anything outside the app could have touched the data. It makes the two
 * self-healing in the safe direction: a number that exists is never re-issued, and
 * a number that once existed is never un-reserved. Numbers of both series may be
 * passed together; each lands on its own mark.
 */
export function reconcileNumberLedger(
  ledger: NumberLedger,
  existingNumbers: Iterable<string>,
): NumberLedger {
  let reconciled = new Map(ledger)

  for (let value of existingNumbers) {
    let parsed = parseDocumentNumber(value)
    if (parsed === null) continue

    let key = ledgerKey(parsed.series, parsed.year)
    let current = reconciled.get(key) ?? 0
    if (parsed.sequence > current) reconciled.set(key, parsed.sequence)
  }

  return reconciled
}

/**
 * Allocates the next number of `series` for `year` and returns it together with the
 * advanced ledger. Never reads the data — see the note at the top of this file.
 *
 * The caller must persist the returned ledger. Allocating and then failing to store
 * the document burns a number, which is the safe direction to fail in: a gap is
 * recoverable, a duplicate is not.
 */
export function allocateDocumentNumber(
  ledger: NumberLedger,
  series: DocumentSeries,
  year: number,
): { ledger: NumberLedger; number: string } {
  let key = ledgerKey(series, year)
  let sequence = (ledger.get(key) ?? 0) + 1

  if (sequence > MAX_SEQUENCE_PER_YEAR) {
    throw new Error(`Rok ${year} vyčerpal číselnou řadu (${MAX_SEQUENCE_PER_YEAR} dokladů).`)
  }

  let advanced = new Map(ledger)
  advanced.set(key, sequence)

  return { ledger: advanced, number: formatDocumentNumber(series, year, sequence) }
}

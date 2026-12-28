import { documentHeading } from '../../domain/document-name.ts'
import type { Invoice, InvoiceItem } from '../../domain/invoice.ts'
import {
  confirmedPayments,
  correctionDirection,
  paymentSentence,
  roundingAmount,
  showsQrSquare,
} from '../../domain/invoice.ts'
import type { Hellers } from '../../domain/public/money.ts'

/**
 * Where a long invoice breaks, decided here rather than left to whatever renders it.
 *
 * `27 Doklad.dc.html` 6c asks for three things no fragmenting renderer can give: the running
 * total carried off the foot of each page and picked up at the head of the next, a narrow
 * header from the second page on, and the totals, note, QR and signature on the last page
 * only. All three need to know which lines land on which page *before* the markup exists, so
 * the split is computed here and the sheet is rendered one page element per page.
 *
 * ## Nothing measures anything
 *
 * The PDF path goes through Google's HTML-to-PDF converter, which runs no script, and the
 * preview's iframe is deliberately given none either — see `sheet-frame-island.tsx`. So the
 * heights below are Arial's own metrics added up block by block against the styles in
 * `invoice-sheet.tsx`. The two files have to move together: the handful of measurements the
 * arithmetic is most sensitive to are exported from here and read by the markup, and the rest
 * are commented with the block they stand for.
 *
 * ## Erring is one-sided
 *
 * A height guessed too large breaks a page early and leaves white space at the foot that
 * nobody will look at twice. Guessed too small it pushes the footer past the foot of the
 * sheet, which on paper is a clipped line and a blank page after it. Every estimate here
 * therefore rounds up, and {@link SLACK_PT} covers what is left over.
 */

/** The document's column: A4 less the 40 pt the `@page` box takes at each side. */
export const SHEET_WIDTH_PT = 515

/**
 * The items table's fixed columns, in points. Popis takes what is left, and that remainder
 * is what decides how many lines a description wraps to — which is the one measurement on
 * this sheet that changes with the invoice rather than with the design.
 */
export const ITEM_COLUMNS_PT = { amount: 90, quantity: 55, unit: 40, unitPrice: 80 } as const

/** `BODY_CELL`'s vertical padding, which every item row carries twice over. */
export const ITEM_CELL_PADDING_PT = 8

/** `BODY_CELL`'s and `HEAD_CELL`'s side padding, taken off both edges of every column. */
export const CELL_GUTTER_PT = 3

/**
 * The box an uploaded signature is set in: `27 Doklad` 6e draws it 18 mm tall and 55 mm
 * wide, here in the point the rest of the sheet measures in. The markup bounds the image
 * with it and `signBandPt` reserves the height on the last page — both read it from here,
 * because when they each kept their own number the sheet printed a box that was 9 pt too
 * tall and 36 pt too narrow, and the pagination measured a document nobody rendered.
 */
export const SIGNATURE_BOX_PT = { height: 51, width: 156 } as const

/**
 * The cell the signature and the line naming who issued the document are set in, left of
 * the QR square. The markup declares it and `signBandPt` wraps the issuer line against it —
 * one number for the same reason {@link SIGNATURE_BOX_PT} is one.
 *
 * It is what the cell is given rather than what it always takes: the band is an auto-laid-out
 * table with an empty cell beside this one, so a name too long for 180 pt takes room from
 * that cell before it wraps. The line count read off this width is therefore a ceiling,
 * which is the direction this file errs in everywhere else too.
 */
export const SIGN_CELL_PT = 180

/**
 * What the footer's right-hand cell is given, so the left one's width — and with it the
 * number of lines the registration wraps to — does not depend on the page count.
 * `Strana 1 / 2 — pokračování na další straně` is the longest label it ever holds, and it
 * measures 161 pt.
 */
export const FOOTER_LABEL_WIDTH_PT = 170

/** A4 less the 15 mm the `@page` box takes at each end. */
const PAGE_CONTENT_PT = ((297 - 2 * 15) / 25.4) * 72

/**
 * What the arithmetic below is allowed to be out by, in points — a little over one line of
 * body text. Without it a single description that wraps one word later than predicted would
 * be enough to push the footer off the page.
 */
const SLACK_PT = 12

/** Arial's `normal` line box: (ascent 1854 + descent 434 + line gap 67) / 2048. */
const NORMAL_LEADING = 1.15

/**
 * What the sheet's display sizes — the title, the number, the party names, the total —
 * actually occupy. A browser rounds a font's ascent and descent to whole pixels before it
 * builds the line box, and at these sizes that rounding is worth more than the tenth of a
 * point it is worth in body text. Measured at 1.25 in Chrome and taken as such, because the
 * error that matters here is the one that reports a block smaller than it prints.
 */
const DISPLAY_LEADING = 1.25

const BODY_SIZE_PT = 10
const LABEL_SIZE_PT = 8
const META_SIZE_PT = 9.75
const PARTY_SIZE_PT = 12
const FOOT_SIZE_PT = 8.5

/** `PARTY_ADDRESS`'s leading, and `SECTION_LABEL`'s and the note block's. */
const ADDRESS_LEADING = 1.55
const META_LEADING = 1.6
const FOOT_LEADING = 1.6

/**
 * How much wider Arial Bold sets than the regular. The table below is the regular's, and a
 * supplier's name is bold — close enough at this size, and wrong in the safe direction.
 */
const BOLD_RATIO = 1.06

/**
 * Arial's advance widths, in thousandths of the font size, grouped by width.
 *
 * They are Helvetica's, which Arial was drawn to match metric for metric, so a string set in
 * either occupies the same room. Anything not listed measures 556, which is what most of the
 * lower case does; a Czech letter is measured by its base, since `NFD` takes the accent off
 * and an accent carries no advance of its own.
 */
const GLYPH_WIDTH_GROUPS: ReadonlyArray<readonly [number, string]> = [
  [191, "'"],
  [222, 'ijl‘’‚'],
  [260, '|'],
  [278, '  ·!,./:;I[\\]ft'],
  [333, '()-`r“”„'],
  [334, '{}'],
  [355, '"'],
  [389, '*'],
  [469, '^'],
  [500, 'Jcksvxyz'],
  [556, '#$0123456789_Labdeghnopqu–'],
  [584, '+<=>~'],
  [611, 'FTZ'],
  [667, '&ABEKPSVXY'],
  [722, 'CDHNRUw'],
  [778, 'GOQ'],
  [833, 'Mm'],
  [889, '%'],
  [944, 'W'],
  [1000, '—'],
  [1015, '@'],
]

const GLYPH_WIDTHS = new Map(
  GLYPH_WIDTH_GROUPS.flatMap(([width, glyphs]) =>
    [...glyphs].map((glyph) => [glyph, width] as const),
  ),
)

const DEFAULT_GLYPH_WIDTH = 556

/** Accents, which `NFD` splits off and which take no room of their own. */
const COMBINING_MARKS = /[̀-ͯ]/

/**
 * The remainder of the table, and the only column whose text is long enough to wrap.
 *
 * Every cell's gutter comes off, not just this one's. The four fixed columns declare a
 * `width` and the cells are `content-box`, so each of them occupies its width *plus* both
 * gutters — 24 pt the description does not get. Measured in Chrome at 220 pt, which is what
 * this arithmetic now says; reading it as 244 pt made every wrapped description a line
 * shorter than it renders, and a page of them overflowed its own height silently, because a
 * `.page` is a fixed box and what does not fit is simply not printed.
 */
const DESCRIPTION_WIDTH_PT =
  SHEET_WIDTH_PT -
  (ITEM_COLUMNS_PT.quantity +
    ITEM_COLUMNS_PT.unit +
    ITEM_COLUMNS_PT.unitPrice +
    ITEM_COLUMNS_PT.amount) -
  5 * 2 * CELL_GUTTER_PT

const UNIT_WIDTH_PT = ITEM_COLUMNS_PT.unit - 2 * CELL_GUTTER_PT

/** What the footer's text is laid out across, once the page label has taken its cell. */
const FOOTER_TEXT_WIDTH_PT = SHEET_WIDTH_PT - FOOTER_LABEL_WIDTH_PT

/** Each party column, which sit side by side with `PARTY_GAP_PT` between them. */
const PARTY_WIDTH_PT = 257
const PARTY_GAP_PT = 33

export type SheetPage = {
  /** Every line before this page, summed. Null on the first, which carries nothing over. */
  broughtForward: Hellers | null
  /** Every line up to and including this page, summed. Null on the last, where the total
      under the rule says the same thing with more authority. */
  carriedForward: Hellers | null
  items: readonly InvoiceItem[]
}

/**
 * What stands where an issued invoice carries its number — in the title, in the
 * continuation header and in the footer, the same form in all three.
 *
 * It states the fact rather than naming the state: the mark across the page already says
 * the sheet is a draft, and a second word for it in the number's place would leave the
 * document describing one absence two ways. A stand-in number would be worse than either —
 * `00000000` looks like a number and can be typed into a ledger.
 */
export const NO_NUMBER = '(bez čísla)'

/** The legal sentence the mark across the page cannot carry, in the fine print instead. */
export const NOT_A_TAX_DOCUMENT = 'Není daňový doklad.'

/**
 * Whether the sheet is a document nobody has issued, and therefore carries `KONCEPT`
 * across the page with the fine print under it.
 *
 * A cancelled document is not this. It has a number, it was a tax document, and it carries
 * `STORNO` rather than `KONCEPT` — so the marker and the sentence below are not its.
 */
export function isDraftSheet(invoice: Invoice): boolean {
  return invoice.status === 'draft'
}

/**
 * Whether the sheet carries a signature strip at all.
 *
 * Three stages, and the last one is nothing: an issued document with a signature prints the
 * image and the name, one without prints the name, and a sheet nobody has issued prints
 * neither — a draft has been issued by no one, so the line naming who issued it would be a
 * claim the document cannot make. The recurring invoice with no appointed signer reaches the
 * same place by the other road: no name, no strip.
 *
 * The test is the status, not the emptiness of the name: a draft carries the name of whoever
 * wrote it, and the sheet is what must not read it.
 */
export function showsSignStrip(invoice: Invoice): boolean {
  return invoice.status !== 'draft' && invoice.issuedBy !== ''
}

/**
 * The sheet's pages, in order, each holding the lines that fit on it.
 *
 * A one-page invoice comes back as a single page carrying nothing over — the common case,
 * and the one every existing invoice takes.
 *
 * The last page is decided by trying to *be* the last page: whatever is left is measured
 * against the room a page has once the totals, the signature band and the note have taken
 * theirs, and only when it does not fit is the page closed with a carried total. That is
 * also what produces the odd-looking page holding no lines at all — an invoice whose last
 * line lands exactly where the totals no longer fit gets a final page of totals, which is
 * 6c's rule that they are never anywhere else.
 */
export function paginateSheet(invoice: Invoice, draftSheet: boolean): SheetPage[] {
  let budget = PAGE_CONTENT_PT - SLACK_PT
  let rows = invoice.items.map(itemRowPt)

  let openingPt = openingBlockPt(invoice) + itemsHeadPt(true)
  let continuingPt = NARROW_HEAD_PT + CARRY_IN_PT + itemsHeadPt(false)
  let closingPt = closingBlockPt(invoice)
  let lastFooterPt = footerPt(invoice, true, draftSheet)
  let openFooterPt = footerPt(invoice, false, draftSheet)

  let pages: SheetPage[] = []
  let next = 0
  let carried = 0

  while (true) {
    let headPt = pages.length === 0 ? openingPt : continuingPt
    let broughtForward = pages.length === 0 ? null : carried

    let asLast = countFitting(rows, next, budget - headPt - closingPt - lastFooterPt)
    if (next + asLast === rows.length) {
      pages.push({ broughtForward, carriedForward: null, items: invoice.items.slice(next) })
      return pages
    }

    /* One line always goes on, however tall: a row taller than a whole page has to overflow
       somewhere, and a page that took none of it would be asked the same question forever. */
    let taken = Math.max(1, countFitting(rows, next, budget - headPt - CARRY_OUT_PT - openFooterPt))
    let items = invoice.items.slice(next, next + taken)

    carried += items.reduce((total, item) => total + item.total, 0)
    pages.push({ broughtForward, carriedForward: carried, items })
    next += taken
  }
}

/** The label under the rule at the foot of every page — 6a's `Strana 1 / 1` and 6c's. */
export function pageLabel(page: number, pages: number): string {
  return page === pages
    ? `Strana ${page} / ${pages}`
    : `Strana ${page} / ${pages} — pokračování na další straně`
}

/**
 * What the footer says beside that label.
 *
 * An unmarked document's last page carries the association's own footer text; every page
 * before that names the document instead — 6c wants the invoice's number on each sheet, so
 * that pages separated on a desk cannot be reassembled wrongly.
 *
 * A draft names the document on **every** page, because that is where 6c's number would be
 * and a sheet without a number still has to account for it: `(bez čísla)` stands in the
 * number's place and `Není daňový doklad.` closes the line. The thank-you belongs to the
 * finished document and returns with it.
 *
 * One line in both states, and that is load-bearing rather than tidy: the footer's height
 * feeds `paginateSheet`, so a second line here would break where the pages break — the same
 * fault the band was removed for.
 *
 * The registration is not here — it is the one line too long to sit beside the label, and
 * `footerWide` gives it the whole column.
 */
export function footerLead(invoice: Invoice, last: boolean, draftSheet: boolean): string[] {
  let { footer, supplier } = invoice.issuer

  if (last && !draftSheet) return [footer].filter((line) => line !== '')

  return [
    [
      invoice.number === null
        ? `${documentHeading(invoice)} ${NO_NUMBER}`
        : `${documentHeading(invoice)} č. ${invoice.number}`,
      supplier.name,
      supplier.ico === '' ? '' : `IČO ${supplier.ico}`,
      draftSheet ? NOT_A_TAX_DOCUMENT : '',
    ]
      .filter((part) => part !== '')
      .join(' · '),
  ]
}

/**
 * The lines under that row, laid out across the whole column.
 *
 * The registration runs to 376 pt and the cell beside the page label is 345 pt, so up there
 * it always breaks — and breaks into a second line whose right-hand half is the empty space
 * under *Strana 2 / 2*. Given the full 515 pt it is one line, and the footer is two lines
 * instead of three. What goes beside the label is what fits there: the short thank-you.
 */
export function footerWide(invoice: Invoice, last: boolean): string[] {
  if (!last) return []

  return [invoice.issuer.supplier.registration].filter((line) => line !== '')
}

/**
 * How many lines an item's description takes in the column it is set in.
 *
 * Exported for one reason: it is the only number in this file that cannot be checked against
 * the file itself. Everything else is arithmetic that agrees with its own constants, so a
 * test of it passes whether or not the sheet renders that way — and when this answered a
 * line too few, every page took one item too many and a `.page` clipped the overflow instead
 * of failing. The test beside this pins it against counts measured in a browser.
 */
export function descriptionLines(description: string): number {
  return lineCount(description, DESCRIPTION_WIDTH_PT, BODY_SIZE_PT)
}

/** How many of the rows from `from` fit in `roomPt`, counting from the top. */
function countFitting(rows: readonly number[], from: number, roomPt: number): number {
  let used = 0
  let count = 0

  while (from + count < rows.length) {
    let next = used + rows[from + count]!
    if (next > roomPt) break
    used = next
    count += 1
  }

  return count
}

/**
 * How wide a string sets, in points.
 *
 * `NFD` first, so `č` measures as `c` does and the combining caron adds nothing — which is
 * how the metric table stays an ASCII table without lying about Czech.
 */
function textWidthPt(text: string, sizePt: number): number {
  let units = 0

  for (let glyph of text.normalize('NFD')) {
    if (COMBINING_MARKS.test(glyph)) continue
    units += GLYPH_WIDTHS.get(glyph) ?? DEFAULT_GLYPH_WIDTH
  }

  return (units / 1000) * sizePt
}

/**
 * How much of a column the wrap model may fill before it calls a line full.
 *
 * The table above is Helvetica's and Arial matches it point for point — but not to the
 * hundredth of one. On a line that ends within a percent of the edge, the model and the
 * browser can disagree about whether the last word still fits, and the model answering
 * "yes" is the one that hurts: the row comes out a line shorter than it renders, the page
 * takes one item too many, and a `.page` clips what does not fit rather than failing.
 *
 * Measured against Chrome on descriptions of one, two, four and five lines: at the full
 * width one of the four came back a line short, at 98 % all four agree. It is the same
 * one-sided erring the header describes, applied where the error is a whole line.
 */
const WRAP_SAFETY = 0.98

/**
 * How many lines a string takes across `widthPt`, wrapped the way a browser wraps it:
 * greedily, at spaces, and never inside a word — a word wider than the column overflows
 * rather than being cut, which is what `word-wrap: normal` does.
 *
 * The no-break space amounts are set with is deliberately not a break opportunity, so it is
 * excluded from the split rather than treated as whitespace.
 */
function lineCount(text: string, widthPt: number, sizePt: number): number {
  let words = text.split(/[^\S ]+/).filter((word) => word !== '')
  if (words.length === 0) return 1

  let room = widthPt * WRAP_SAFETY
  let spacePt = textWidthPt(' ', sizePt)
  let lines = 1
  let used = 0

  for (let word of words) {
    let wordPt = textWidthPt(word, sizePt)

    if (used === 0) {
      used = wordPt
    } else if (used + spacePt + wordPt <= room) {
      used += spacePt + wordPt
    } else {
      lines += 1
      used = wordPt
    }
  }

  return lines
}

/** A stack of `lines` set at `sizePt`, at the leading its style gives it. */
function textPt(lines: number, sizePt: number, leading = NORMAL_LEADING): number {
  return lines * sizePt * leading
}

/**
 * One line of the items table: its padding, its border, and however many lines its tallest
 * cell wraps to. Description and unit are the only two that can wrap — the three numeric
 * columns are wider than any amount this association bills.
 */
function itemRowPt(item: InvoiceItem): number {
  let lines = Math.max(
    lineCount(item.description, DESCRIPTION_WIDTH_PT, BODY_SIZE_PT),
    lineCount(item.unit, UNIT_WIDTH_PT, BODY_SIZE_PT),
  )

  return 2 * ITEM_CELL_PADDING_PT + textPt(lines, BODY_SIZE_PT) + BORDER_HAIRLINE_PT
}

/** `0.75pt`, the rule under every row and under the column headings. */
const BORDER_HAIRLINE_PT = 0.75

/** The heading row: its type, the 6 pt under it and the rule, plus the table's own margin. */
function itemsHeadPt(first: boolean): number {
  return (first ? 24 : 4) + textPt(1, 9) + 6 + BORDER_HAIRLINE_PT
}

/**
 * The title line and the heavy rule under it, with 9 pt between them.
 *
 * One row whatever the document is: the title cell is 21 pt and the cell beside it — the
 * number, or `(bez čísla)` — is 16.5 pt, so the taller of the two decides and a draft's title
 * occupies exactly what an issued invoice's does. Nothing above the items table is charged
 * for the mark across the page, because it is out of flow.
 */
const TITLE_PT = textPt(1, 21, DISPLAY_LEADING) + 9 + 1.5

/**
 * The narrow header from the second page on: the invoice's number beside the customer and
 * the due date, over a rule.
 */
const NARROW_HEAD_PT = textPt(1, PARTY_SIZE_PT, DISPLAY_LEADING) + 7.5 + 1

/** `Převod ze strany N`, under that header. */
const CARRY_IN_PT = 10.5 + textPt(1, BODY_SIZE_PT) + 1.5

/** `Převod na stranu N`, under the last row a page took. */
const CARRY_OUT_PT = 9 + textPt(1, BODY_SIZE_PT)

/** Everything above the items table on page one. */
function openingBlockPt(invoice: Invoice): number {
  return TITLE_PT + correctsLinePt(invoice) + partiesPt(invoice) + payBandPt(invoice)
}

/** `K faktuře:` under the rule, on a corrective document only. */
function correctsLinePt(invoice: Invoice): number {
  return invoice.corrects === null ? 0 : 9 + textPt(1, BODY_SIZE_PT)
}

/** Supplier and customer side by side; the taller column decides. */
function partiesPt(invoice: Invoice): number {
  let { supplier } = invoice.issuer
  let { customer } = invoice

  let supplierPt = partyColumnPt(
    supplier.name,
    [supplier.street, [supplier.zip, supplier.city].filter((part) => part !== '').join(' ')],
    [supplier.ico, supplier.email, supplier.web],
    PARTY_WIDTH_PT - PARTY_GAP_PT,
  )

  let customerPt = partyColumnPt(
    customer.name,
    [customer.street, [customer.zip, customer.city].filter((part) => part !== '').join(' ')],
    [customer.identificationNumber, customer.taxNumber],
    PARTY_WIDTH_PT + 1,
  )

  return 22 + Math.max(supplierPt, customerPt)
}

/**
 * `DODAVATEL`, the name, the address, and the `IČO:`-style fields under it. The first field
 * is set 8 pt off the address and the rest 2 pt apart, so they are counted separately.
 */
function partyColumnPt(
  name: string,
  address: readonly string[],
  fields: readonly string[],
  widthPt: number,
): number {
  let nameLines = lineCount(name, widthPt / BOLD_RATIO, PARTY_SIZE_PT)
  let addressLines = address.filter((line) => line !== '').length
  let fieldCount = fields.filter((field) => field !== '').length

  return (
    textPt(1, LABEL_SIZE_PT) +
    5 +
    textPt(nameLines, PARTY_SIZE_PT, DISPLAY_LEADING) +
    3 +
    textPt(addressLines, BODY_SIZE_PT, ADDRESS_LEADING) +
    (fieldCount === 0
      ? 0
      : 8 + textPt(1, META_SIZE_PT) + (fieldCount - 1) * (2 + textPt(1, META_SIZE_PT)))
  )
}

/**
 * The tinted panel: its border, its padding, and the taller of its two stacks of rows. A
 * corrective document that lowers the invoice prints the right stack alone, and that without its
 * due date.
 */
function payBandPt(invoice: Invoice): number {
  let { supplier } = invoice.issuer

  let orderRows = invoice.orderNumber === '' ? 0 : 1
  let leftRows = 1 + [supplier.accountNumber, supplier.iban].filter((field) => field !== '').length

  let rows =
    correctionDirection(invoice) === 'decrease' ? 2 + orderRows : Math.max(leftRows, 3 + orderRows)

  return 22 + 2 * BORDER_HAIRLINE_PT + 2 * 13 + textPt(rows, BODY_SIZE_PT) + (rows - 1) * 5
}

/**
 * Everything under the items table on the last page, footer excepted.
 *
 * The storno ražba is not in here and does not belong: it is positioned over the sheet
 * rather than laid out in it, so it takes no room from the lines. Its date does — that is an
 * ordinary line of the closing note block.
 */
function closingBlockPt(invoice: Invoice): number {
  let sentence = paymentSentence(invoice)

  let noteLines =
    (invoice.status === 'cancelled' && invoice.cancelledOn !== null ? 1 : 0) +
    lineCount(invoice.issuer.vatNote, SHEET_WIDTH_PT, META_SIZE_PT) +
    (invoice.note === ''
      ? 0
      : lineCount(`Poznámka: ${invoice.note}`, SHEET_WIDTH_PT, META_SIZE_PT)) +
    /* Measured against a column 6 % narrower than it is, the way `partyBlockPt` measures a
       bold name: the slot is set in bold and Arial Bold takes that much more room. Reporting
       a line too many costs white space; a line too few costs the footer its page. */
    (sentence === null
      ? 0
      : lineCount(
          `${sentence.opening} ${sentence.state} ${sentence.closing}`,
          SHEET_WIDTH_PT / BOLD_RATIO,
          META_SIZE_PT,
        ))

  return (
    stepRowsPt(invoice) +
    TOTAL_PT +
    20 +
    textPt(noteLines, META_SIZE_PT, META_LEADING) +
    signBandPt(invoice)
  )
}

/**
 * The rows between the items and the rule, which vary with the invoice rather than the design.
 *
 * One for the sum of the items, one for a rounding that is not zero, and one for every
 * confirmed payment — the same three the markup draws, counted here from the same domain
 * predicate so a long-settled invoice cannot break a page the sheet did not expect. An
 * invoice with no step at all draws no table, hence no margin either.
 */
function stepRowsPt(invoice: Invoice): number {
  let rounded = roundingAmount(invoice) === 0 ? 0 : 1
  let payments = confirmedPayments(invoice.payments).length

  if (rounded + payments === 0) return 0

  let rows = 1 + rounded + payments

  return 6 + rows * (2 * ITEM_CELL_PADDING_PT + textPt(1, BODY_SIZE_PT) + BORDER_HAIRLINE_PT)
}

/** The heavy rule, the 11 pt under it and the amount, which is the tallest type on the page. */
const TOTAL_PT = 1.5 + 11 + textPt(1, 19.5, DISPLAY_LEADING)

/**
 * The QR square beside the signature. The code and the placeholder that stands in for it are
 * both 104 px, which is 78 pt, and the signature is bounded by its own `max-height` — so the
 * band is the same height whichever of them a given document happens to carry.
 *
 * A document that keeps no square leaves the band to the signature alone — `showsQrSquare`
 * is the same predicate the markup renders from, so the two cannot disagree about a block
 * worth 92 pt of the last page.
 */
function signBandPt(invoice: Invoice): number {
  let qrPt = showsQrSquare(invoice) ? textPt(1, LABEL_SIZE_PT) + 5 + 78 : 0

  /* The drawn box, the 4 pt the wrapper pads under it in invoice-sheet.tsx, and however
     many lines the issuer line wraps to — measured against a cell 6 % narrower than it is,
     the way `partyColumnPt` measures a bold name, since the name in it is set in bold and
     nothing bounds a display name coming from Google. Zero on a sheet that prints no strip
     at all: the place a strip does not take is not held for it, which is the rule the
     missing image already follows (`Doklad 6e`, case 12). */
  let signaturePt = showsSignStrip(invoice)
    ? (invoice.issuer.signature === null ? 0 : SIGNATURE_BOX_PT.height + 4) +
      textPt(
        lineCount(
          `${invoice.issuerLabel}: ${invoice.issuedBy}`,
          SIGN_CELL_PT / BOLD_RATIO,
          META_SIZE_PT,
        ),
        META_SIZE_PT,
      )
    : 0

  return 27 + Math.max(qrPt, signaturePt)
}

/** The rule at the foot of the page and the fine print under it. */
function footerPt(invoice: Invoice, last: boolean, draftSheet: boolean): number {
  /* Two widths, because the two rows have two: the first shares its line with the page
     label, the second has the column to itself. */
  let lines =
    footerLead(invoice, last, draftSheet).reduce(
      (total, line) => total + lineCount(line, FOOTER_TEXT_WIDTH_PT, FOOT_SIZE_PT),
      0,
    ) +
    footerWide(invoice, last).reduce(
      (total, line) => total + lineCount(line, SHEET_WIDTH_PT, FOOT_SIZE_PT),
      0,
    )

  return 18 + BORDER_HAIRLINE_PT + 9 + textPt(Math.max(1, lines), FOOT_SIZE_PT, FOOT_LEADING)
}

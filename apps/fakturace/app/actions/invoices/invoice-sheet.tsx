import { unsafeHTML } from 'remix/component'
import type { Handle } from 'remix/component'

import { formatDate } from '../../domain/dates.ts'
import { documentHeading } from '../../domain/document-name.ts'
import type { Invoice, InvoiceItem } from '../../domain/invoice.ts'
import {
  confirmedPayments,
  correctionDirection,
  dueDateOnDocument,
  outstandingAmount,
  paymentOnDocumentLabel,
  paymentSentence,
  roundingAmount,
  showsQrSquare,
  sumItems,
  variableSymbol,
} from '../../domain/invoice.ts'
import type { Hellers } from '../../domain/public/money.ts'
import {
  formatAmount,
  formatDifference,
  formatQuantity,
  formatSigned,
} from '../../domain/public/money.ts'
import { CURRENCY_CODE } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { DOC_TOKENS_CSS } from '../../ui/tokens.ts'
import {
  CELL_GUTTER_PT,
  FOOTER_LABEL_WIDTH_PT,
  ITEM_CELL_PADDING_PT,
  ITEM_COLUMNS_PT,
  NO_NUMBER,
  SHEET_WIDTH_PT,
  SIGNATURE_BOX_PT,
  SIGN_CELL_PT,
  footerLead,
  footerWide,
  isDraftSheet,
  pageLabel,
  paginateSheet,
  showsSignStrip,
} from './invoice-sheet-pages.ts'

/**
 * The printable invoice — the document a PDF is rendered from, and the one the preview
 * screen hangs in an `<iframe>`.
 *
 * ## Why this looks like 2005 HTML
 *
 * The PDF path stays with Apps Script: the app will POST this markup to a script
 * that hands it to Google's HTML-to-PDF converter and files the result in Drive.
 * That converter is old and conservative — no flexbox, no grid, no external fonts,
 * no stylesheet — so the layout is tables with inline styles, exactly as
 * `invoice-template.html` is today, and widths are in points because that is what
 * the converter measures the page in. A4 is 595 pt wide, so 515 pt of content
 * leaves a 40 pt margin.
 *
 * Those tables place things, they do not tabulate them, and they say so with
 * `role="presentation"` — an iframe's document is part of the accessibility tree, so
 * without it a reader walks into a dozen announced tables to reach the one that means
 * something. `class="items"` is that one and keeps its `<thead>` and `<th>`. An attribute is
 * also the whole of what may be done about it in here: it adds no box, and
 * `invoice-sheet-pages.ts` measures this markup by hand.
 *
 * Alignment is `left` and `right` for the same reason, where the screens say `start` and
 * `end`: nothing promises that this converter implements CSS logical values, no test
 * exercises it, and a figure against the wrong edge is discovered in a document already in
 * a customer's hands. A printed Czech invoice has no writing mode to adapt to, so the
 * physical value asks for exactly what it wants and depends on nothing to get it.
 *
 * The `<style>` block carries `@page` and the token declarations every inline style
 * reads, so it is not optional: a converter that ignores it files an invoice with no
 * colour at all. If a filed PDF ever comes back grey, this is the first thing to
 * suspect, and the fix is to inline the eleven declarations onto the sheet — or, if the
 * converter turns out not to understand `var()` either, to resolve them to literals.
 *
 * ## The design, inside those constraints
 *
 * The document follows `27 Doklad` 6a of the Claude Design project: a rule under the
 * "Faktura" line, the two parties side by side under small uppercase labels, the
 * payment and dates in one tinted panel, the items, and a heavier rule above a
 * total set two sizes larger than anything near it. What could not come across is
 * the design's typeface and its flex/grid scaffolding — Inter is a web font this
 * document cannot load and the converter has no flexbox, so the type is Arial and
 * the scaffolding is tables.
 *
 * Sizes are the design's, converted at 1px = 0.75pt. Colours come from `--doc-*`,
 * and that set is the *only* one this document is given: `DOC_TOKENS_CSS` carries
 * the paper's eleven values and nothing else, so `var(--color-bg)` written here
 * would resolve to nothing. The guarantee that an invoice prints white whatever
 * the app is set to is therefore structural — there is no token in scope that
 * leads back into the theme — rather than a rule somebody has to remember. The
 * preview screen is a second document for exactly that reason (`02 Zkouška tvar a doklad - doklad` 06):
 * the browser holds the boundary, so the chrome outside can be ordinary app.
 *
 * ## Pages, not a scroll
 *
 * The document is a list of `.page` elements, each one A4 at its true size with the
 * padding the `@page` margin already implies. Which lines land on which page is decided
 * by `paginateSheet` before any of this is rendered, because 6c's carried totals and its
 * narrow continuation header need to know the answer in order to exist at all — see
 * `invoice-sheet-pages.ts`, whose arithmetic is against the styles written here.
 *
 * So what the screen frames is what the printer produces, and nothing here draws a desk, a
 * radius or a shadow: those belong to the screen around it, and a shadow written on the
 * paper would be a shadow in the PDF.
 *
 * Each page is its own column, which is what puts the signature and the footer on the foot
 * of the sheet rather than under the last thing that happened to be written: `.sign-band`'s
 * auto margin, and the footer's on a page that has no band, eat whatever room is left over.
 *
 * The association's logo is deliberately *not* here, and 6c's narrow header does not carry
 * one either. `27 Doklad` 6b offered it, fed by a Settings field, and that option is not
 * being built: on an invoice a logo is decoration, and the document is read for its number,
 * its parties and its total. 6b is now a rejected variant and the field is gone from
 * `11 Nastavení` with it, so 6a is the only letterhead — which is also why a version records
 * no template. The e-mail carrying the invoice is untouched by this and still has its mark.
 *
 * Content is Czech: this is the document a customer receives. The law asks little of it —
 * §11 zákona o účetnictví names the particulars of an účetní doklad and §435 občanského
 * zákoníku the issuer's own identification — and the rest is this association's choice: the
 * due date, the bank coordinates, the note about VAT. Nor is any of it a promise the file
 * keeps: a field whose setting is empty does not print, and a corrective document that lowers
 * the invoice keeps the tinted panel without the column a payer reads from.
 *
 * ## What the sheet says about itself
 *
 * Two documents are not ordinary invoices, and both say so the same way: one word across
 * every page, out of flow and under the type — `KONCEPT` faintly on a document nobody has
 * issued, `STORNO` at full strength on one that was cancelled (`27 Doklad - mezní stavy` 9d, 11 and 8).
 * This page prints, and a draft that printed like an invoice is a document somebody could
 * act on.
 *
 * Being out of flow is the point rather than a convenience: a block at the top would take
 * room off page one, and a draft would then break where the invoice it becomes does not.
 *
 * What is *hidden* differs by case, so the template reads each part from the thing it is
 * actually about — `invoice.number`, `status`, `series` — rather than from one flag:
 *
 * - **A draft** has no number yet, and numbers are never handed out twice, so nothing
 *   may invent one. No number means no variable symbol, which means no QR code
 *   either — those three fall out of `invoice.number` being empty.
 * - **An issued invoice** keeps its number through an edit. Number, variable symbol
 *   and QR are all shown for real, the QR carrying the amount *as saved* — which is
 *   the whole point of looking.
 */

/* The document set, by role. There is no fourth grey and no separate rule for the
   items table: its header reads the same line as the block frames and the same ink
   as the field labels, because on paper a table header is a label rather than a
   piece of structure. If that rule ever needs more weight, it is thickness or
   spacing, not another shade. */
const INK = 'var(--doc-ink)'
const BODY = 'var(--doc-ink-body)'
const MUTED = 'var(--doc-ink-soft)'
const PANEL = 'var(--doc-panel)'
const LINE_SOFT = 'var(--doc-line-soft)'
const DIVIDER = 'var(--doc-line)'
const ALARM = 'var(--doc-mark)'
/* The paper's one corner, and its only reader — the payment band. The square promising a QR
   code is square, and nothing else on the sheet rounds. */
const RADIUS = 'var(--doc-radius)'

const COLUMN_PT = `${SHEET_WIDTH_PT}pt`

/** What the currency reads as on the paper, for the two places that print an amount. */
const CURRENCY_LABEL = CURRENCY_CODE === 'CZK' ? 'Kč' : CURRENCY_CODE

const SHEET_CSS = `
@page {
  size: A4;
  /*
   * The side margin is the document's own width read backwards: A4 is 595.28 pt, the
   * document is laid out at 515 pt, and 40 pt a side is exactly what is left. Give it
   * a round 15mm instead and the content is ~5 pt too wide for the page box, which
   * Chrome hides by scaling the whole page down and other browsers by clipping it —
   * the same invoice, a different size on each machine. Vertically there is room to
   * spare, so that margin can stay round.
   */
  margin: 15mm 40pt;
}

html {
  /* In the stylesheet rather than a <meta>, which the converter does not read. */
  color-scheme: light;
}

/*
 * Pinned light here as well as on the root: the paper stays white even if whatever
 * surrounds it ever stops being.
 */
body {
  margin: 0;
  color-scheme: light;
  background: var(--doc-bg);
}

/*
 * A sheet of paper, at its true size. The padding is the @page margin written again, so the
 * frame the preview screen puts around this document is the sheet the printer produces —
 * and nothing has to be measured twice to keep them agreeing.
 *
 * The height is fixed rather than minimum, because a page is a page: it is what gives the
 * auto margins below the slack they eat, and it is what makes the preview's seam land where
 * the printer's break does.
 *
 * That fixed height is also what the storno stamp is positioned against: a percentage from
 * the top needs a containing block that knows how tall it is, and both this height and the
 * print one below are definite.
 */
.page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  height: 297mm;
  padding: 15mm 40pt;
  position: relative;
  width: 210mm;
}

@media print {
  /*
   * The page box supplies the margin when printing, so the padding that stands in for
   * it on screen would be counted twice — and the height it leaves is what the column
   * has to fill, not the whole sheet. 297mm less the 15mm at each end: asking for the
   * full A4 inside a box that small would push a blank page out of every invoice.
   */
  .page {
    height: 267mm;
    padding: 0;
    width: auto;
  }

  /* Where the sheet breaks. Which lines are on which side of it was settled before any of
     this was rendered, so the renderer is only being told to honour the decision. */
  .page + .page {
    break-before: page;
  }

  /*
   * The fill carries meaning rather than decoration, and browsers drop background
   * colours when printing unless told not to: the payment panel is the block a person
   * pays from, and a printed invoice whose payment details read as ordinary text is
   * one they have to hunt through.
   */
  .pay-band {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* A guard rather than the mechanism: the split above already keeps each of these whole,
     and this is what stops a row from being cut in half if it ever measures taller here
     than the arithmetic predicted. */
  .pay-band,
  .sign-band,
  .items tr {
    break-inside: avoid;
  }
}
`

/* Replaces the legacy border/cellpadding/cellspacing attributes. */
const TABLE_RESET = { borderCollapse: 'collapse', borderSpacing: 0 } as const

/**
 * The label above a block of the sheet — "Dodavatel", "QR platba".
 *
 * Ordinary text, like every other label on the page. A section heading and a field
 * label both name what sits under them, so the document has one way of writing that
 * rather than two. Small caps on the sheet belong to the mark and nothing else.
 */
const SECTION_LABEL = {
  color: MUTED,
  fontSize: '8pt',
  paddingBottom: '5pt',
} as const

const PARTY_NAME = {
  fontSize: '12pt',
  fontWeight: 'bold',
  paddingBottom: '3pt',
} as const

const PARTY_ADDRESS = {
  color: BODY,
  fontSize: '10pt',
  lineHeight: 1.55,
} as const

const PARTY_FIELD = {
  color: BODY,
  fontSize: '9.75pt',
  paddingTop: '2pt',
} as const

const PANEL_LABEL = {
  color: MUTED,
  paddingRight: '12pt',
  whiteSpace: 'nowrap',
} as const

const HEAD_CELL = {
  borderBottom: `0.75pt solid ${DIVIDER}`,
  color: MUTED,
  fontSize: '9pt',
  fontWeight: 'normal',
  padding: `0 ${CELL_GUTTER_PT}pt 6pt`,
} as const

const BODY_CELL = {
  borderBottom: `0.75pt solid ${LINE_SOFT}`,
  padding: `${ITEM_CELL_PADDING_PT}pt ${CELL_GUTTER_PT}pt`,
} as const

/** The amount column of the totals stack, which the carried totals line up with. */
const AMOUNT_COLUMN_PT = '170pt'

const FOOTER_CELL = {
  borderTop: `0.75pt solid ${DIVIDER}`,
  color: MUTED,
  fontSize: '8.5pt',
  lineHeight: 1.6,
  paddingTop: '9pt',
} as const

export type InvoiceSheetProps = {
  /** A null `number` means none has been allocated yet: the doklad is a draft. */
  invoice: Invoice
  /**
   * Set when this markup is going to the PDF converter rather than to a browser.
   *
   * It carries the signature because that is the one thing the converter cannot
   * fetch for itself: it resolves no external images, so the route the browser uses
   * would arrive as a blank space on the document the customer receives — see
   * `docs/signature.md`.
   */
  pdf?: { signatureDataUrl: string | null }
  /**
   * PNG `data:` URI, embedded so the document stays self-contained.
   *
   * Null whenever `hasPaymentQrCode` is false — most often on a draft, which has no
   * variable symbol to pay yet and gets the placeholder square instead. The caller asks
   * that predicate rather than deciding for itself, so the screen and the filed PDF
   * cannot disagree about what the customer is holding.
   */
  qrCodeDataUrl: string | null
}

/**
 * The square the code will occupy, on a document whose number has not been handed out.
 *
 * **An outline, and square in both senses of the word.** A QR code is a square of modules
 * with a quiet zone inside its own edge, so the space it is promised is drawn the same way:
 * `27 Doklad - mezní stavy.dc.html` 9d case 11 — no rounding, no padding, no fill.
 *
 * No fill, and it needs no condition to say so: this is drawn only where the document has no
 * number, and 11 gives such a sheet a single ground, paper, because `KONCEPT` runs under the
 * column and a filled block would cut the mark's stroke and hand it back further along.
 *
 * A table because the text is centred on both axes and the converter has neither grid nor
 * flexbox; `vertical-align` on a cell is the one way it understands.
 */
const QR_PLACEHOLDER = {
  border: `0.75pt solid ${LINE_SOFT}`,
  boxSizing: 'border-box',
  height: '78pt',
  width: '78pt',
} as const

const QR_PLACEHOLDER_CELL = {
  color: MUTED,
  fontSize: '7pt',
  lineHeight: 1.6,
  textAlign: 'center',
  verticalAlign: 'middle',
} as const

/**
 * Where the mark hangs: across the middle of the sheet, a little above it so it runs over
 * the items rather than over the total's own heavy rule.
 *
 * Out of flow, so it costs the page no room and `invoice-sheet-pages.ts` has nothing to add
 * for it — which is the whole reason a claim about the sheet is made this way and not with a
 * block at the top. A renderer that understands no `transform` prints the same box upright,
 * which is a mark missing its angle rather than a document missing its marking.
 *
 * `z-index: 0` against the column's `1`: the mark goes under the type, and under the fills
 * that are switched off on a marked sheet for the same reason.
 */
const DOCUMENT_MARK = {
  left: 0,
  pointerEvents: 'none',
  position: 'absolute',
  textAlign: 'center',
  top: '43%',
  width: '100%',
  zIndex: 0,
} as const

/**
 * One shape for both claims a sheet can make about itself, differing in the word and in the
 * strength — `27 Doklad - mezní stavy` 9d: *"8 · Storno a 11 · Koncept kreslí jedna komponenta se dvěma
 * argumenty — slovem a krytím."*
 *
 * Sized against the column rather than against the design's cutout, which is drawn at the
 * application's scale (9d: *"schematické výřezy pravidel, ne listy"*).
 *
 * **Both strengths are under 1**, and 11 says why so that neither is read as a value somebody
 * once forgot to finish: a figure crossing the stroke at full strength composes to 2,10 : 1
 * and is barely legible, and at 76 pt the stroke crosses a good part of the column a
 * cancelled document is kept for. At 0,4 that figure reads at 7,6 : 1 while the mark itself
 * still holds 2,19 : 1 against the paper — against the draft's 1,29 : 1, so which of the two
 * is the stronger claim is not in doubt.
 *
 * The family is named rather than inherited because the mark hangs off the page rather than
 * off the column that declares it, and what it would otherwise inherit is the browser's
 * default serif.
 */
function documentMark(word: string, opacity: number) {
  return (
    <div class="document-mark" style={DOCUMENT_MARK}>
      <span
        style={{
          color: ALARM,
          display: 'inline-block',
          fontFamily: 'var(--doc-font-family)',
          fontSize: '76pt',
          fontWeight: 'bold',
          /* A literal where the rest of the sheet reads the scale: 4pt is this one shape's
             own measurement at 76pt, not a rung anything else could stand on (`02 Zkouška tvar a doklad`
             05). */
          letterSpacing: '4pt',
          opacity,
          transform: 'rotate(-11deg)',
        }}
      >
        {word}
      </span>
    </div>
  )
}

function cityLine(zip: string, city: string): string {
  return [zip, city].filter((part) => part !== '').join(' ')
}

/**
 * The narrow header 6c gives every page after the first: the document's identity and where
 * the reader is in it, over a rule. Everything the first page opens with — the addresses,
 * the payment panel — is deliberately not repeated.
 *
 * Four fields, and the count is the rule rather than what fitted: `27 Doklad` 6c names the
 * continuation header as *"číslo faktury, odběratel, splatnost, strana X / Y — a nic
 * dalšího"*, because this is not a second header but the smallest label a sheet can be
 * recognised by once a stack of them has been separated on a desk. So the supplier, the QR
 * and the mark are absent by the rule, not by omission — and there is no logo either, 6b's
 * variant with one having been dropped.
 */
function continuationHeader(invoice: Invoice, page: number, pages: number) {
  let rule = { borderBottom: `1pt solid ${INK}`, paddingBottom: '7.5pt' } as const

  return (
    <table role="presentation" style={{ ...TABLE_RESET, width: COLUMN_PT }}>
      <tr style={{ verticalAlign: 'baseline' }}>
        <td style={rule}>
          <span style={{ fontSize: '12pt', fontWeight: 'bold' }}>
            {invoice.number === null
              ? `${documentHeading(invoice)} ${NO_NUMBER}`
              : `${documentHeading(invoice)} č. ${invoice.number}`}
          </span>{' '}
          <span style={{ color: MUTED, fontSize: '9.75pt' }}>
            {invoice.customer.name} · splatnost {dueDateOnDocument(invoice)}
          </span>
        </td>
        <td
          style={{
            ...rule,
            color: MUTED,
            fontSize: '8pt',
            textAlign: 'right',
            whiteSpace: 'nowrap',
          }}
        >
          Strana {page} / {pages}
        </td>
      </tr>
    </table>
  )
}

/**
 * The running total handed across a break — "Převod na stranu 2" under the last row a page
 * took, "Převod ze strany 1" over the first row of the next.
 *
 * It sits in the totals stack's own column so the figure lands directly above the grand
 * total on the last page: the two are the same running number, one of them finished.
 */
function carriedTotal(label: string, amount: Hellers, padding: string) {
  return (
    <table role="presentation" style={{ ...TABLE_RESET, width: COLUMN_PT }}>
      <tr>
        <td style={{ color: MUTED, padding, textAlign: 'right' }}>{label}</td>
        <td
          style={{
            fontWeight: 'bold',
            padding,
            textAlign: 'right',
            whiteSpace: 'nowrap',
            width: AMOUNT_COLUMN_PT,
          }}
        >
          {formatAmount(amount)} {CURRENCY_LABEL}
        </td>
      </tr>
    </table>
  )
}

/**
 * The lines this page carries.
 *
 * `thead` on every page rather than one repeated by the renderer: each page is its own
 * table, so the heading is written where 6c wants it seen.
 */
function itemsTable(invoice: Invoice, items: readonly InvoiceItem[], first: boolean) {
  return (
    <table
      class="items"
      style={{ ...TABLE_RESET, marginTop: first ? '24pt' : '4pt', width: COLUMN_PT }}
    >
      <thead>
        <tr>
          <th style={{ ...HEAD_CELL, textAlign: 'left' }}>Popis</th>
          <th
            style={{
              ...HEAD_CELL,
              textAlign: 'right',
              width: `${ITEM_COLUMNS_PT.quantity}pt`,
            }}
          >
            Množství
          </th>
          <th style={{ ...HEAD_CELL, textAlign: 'left', width: `${ITEM_COLUMNS_PT.unit}pt` }}>
            MJ
          </th>
          <th
            style={{
              ...HEAD_CELL,
              textAlign: 'right',
              width: `${ITEM_COLUMNS_PT.unitPrice}pt`,
            }}
          >
            Cena / MJ
          </th>
          <th
            style={{
              ...HEAD_CELL,
              textAlign: 'right',
              width: `${ITEM_COLUMNS_PT.amount}pt`,
            }}
          >
            Celkem
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.position} style={{ verticalAlign: 'top' }}>
            <td style={BODY_CELL}>{item.description}</td>
            <td style={{ ...BODY_CELL, textAlign: 'right' }}>{formatQuantity(item.quantity)}</td>
            <td style={BODY_CELL}>{item.unit}</td>
            <td style={{ ...BODY_CELL, textAlign: 'right' }}>
              {formatSigned(item.unitPrice, formatAmount)}
            </td>
            <td style={{ ...BODY_CELL, textAlign: 'right' }}>
              {formatSigned(item.total, formatAmount)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * The rule at the foot of every page and the fine print under it.
 *
 * The last page carries the association's registration, as 6a draws it; the pages before it
 * name the document instead, so sheets separated on a desk cannot be put back together
 * wrongly. A draft names it on every page — `footerLead` says why. On a page with no
 * signature band it is the footer's own auto margin that holds it against the foot of the
 * sheet.
 *
 * Two rows rather than 6a's one, and the order is what buys it: the short line shares the
 * first with the page label, and the registration — too long for the 345 pt left beside
 * that label — takes the second across the whole column. It fits there in one line, so the
 * footer is two lines deep instead of three.
 */
function pageFooter(invoice: Invoice, page: number, pages: number, draftSheet: boolean) {
  let last = page === pages
  let wide = footerWide(invoice, last)

  return (
    <div style={{ marginTop: last ? '0' : 'auto', paddingTop: '18pt' }}>
      <table role="presentation" style={{ ...TABLE_RESET, width: COLUMN_PT }}>
        <tr style={{ verticalAlign: 'top' }}>
          <td style={FOOTER_CELL}>
            {footerLead(invoice, last, draftSheet).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </td>
          <td
            style={{
              ...FOOTER_CELL,
              paddingLeft: '20pt',
              textAlign: 'right',
              width: `${FOOTER_LABEL_WIDTH_PT}pt`,
            }}
          >
            {pageLabel(page, pages)}
          </td>
        </tr>
        {wide.length === 0 ? null : (
          <tr>
            {/* The rule belongs to the footer, not to each of its rows: a second one here
                would cut the fine print in half. */}
            <td colSpan={2} style={{ ...FOOTER_CELL, borderTop: 'none', paddingTop: 0 }}>
              {wide.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </td>
          </tr>
        )}
      </table>
    </div>
  )
}

export function InvoiceSheetDocument(handle: Handle<InvoiceSheetProps>) {
  return () => {
    let { invoice, pdf, qrCodeDataUrl } = handle.props

    /* What was added or taken off to reach the amount due. Zero on most documents. */
    let rounding = roundingAmount(invoice)
    /* Deducted line by line above the rule, so the figure under it is what is still owed. */
    let paid = confirmedPayments(invoice.payments)

    /*
     * A corrective document keeps the invoice's shape and changes words: its heading and a line
     * naming the invoice it corrects (`27 Doklad - mezní stavy` 9d case 7). One that lowers the invoice asks
     * for nothing (`25 Opravný doklad` 7j), so it prints its amounts below zero under *Celkem
     * k dobru* and a panel without every cell a payer reads from — the left column and the due
     * date. Its QR code falls with them, but through `showsQrSquare` rather than through here —
     * that predicate holds every reason the block can be absent, and the paginator reads the
     * same one. A raise keeps the invoice's panel and its *Celkem k úhradě*.
     */
    let isDecrease = correctionDirection(invoice) === 'decrease'
    let symbol = variableSymbol(invoice)
    /* What stands under the rule: the remainder on anything that is paid — an increase included —
       and the whole change on a decrease, which takes no payments to deduct. */
    let due = isDecrease ? invoice.total : outstandingAmount(invoice.total, invoice.payments)
    let isCancelled = invoice.status === 'cancelled'
    /*
     * The one slot under the totals, and what may stand in it. The code while money is
     * still owed by transfer, the sentence when it changes hands at the counter, and
     * nothing at all once the invoice is settled — never two of them, because a sheet
     * offering something to scan beside a paid amount invites a second payment.
     */
    let sentence = paymentSentence(invoice)
    let showsQrBlock = showsQrSquare(invoice)
    /*
     * The two claims a sheet makes about itself, and the one question the rest of the
     * template asks: `marked` decides the ground the document is set on, `draftSheet` the
     * word and the strength. A cancelled draft cannot arise — `applyCancel` refuses one
     * (`data/invoice-transitions.ts`) — so the two never both hold.
     */
    let draftSheet = isDraftSheet(invoice)
    let marked = draftSheet || isCancelled
    /*
     * Our side of the page comes off the document, never off today's settings.
     * `IssuingParty` is copied when the invoice is written precisely so that a reprint
     * two years later still matches the copy the customer holds — reading `settings`
     * here would store that snapshot faithfully and then ignore it at the one moment
     * it exists for. A draft loses nothing: its issuer is built from live settings by
     * `previewInvoice`, so it still shows what it will print.
     */
    let signStrip = showsSignStrip(invoice)
    let { signature, supplier, vatNote } = invoice.issuer
    let { customer } = invoice

    let supplierCity = cityLine(supplier.zip, supplier.city)
    let customerCity = cityLine(customer.zip, customer.city)

    /*
     * The browser gets the route, which is cacheable and keeps the page small; the
     * converter gets the bytes inline, because it fetches nothing. A signature the
     * caller could not read comes out as no signature rather than as a broken image:
     * an empty `src` is a request for the page itself in most browsers.
     */
    let signatureSrc =
      signature === null
        ? null
        : pdf === undefined
          ? routes.settings.signatureImage.href({ key: signature.key })
          : pdf.signatureDataUrl

    let pages = paginateSheet(invoice, draftSheet)

    return (
      <html lang="cs">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>
            {invoice.number === null
              ? 'Náhled faktury'
              : `${documentHeading(invoice)} ${invoice.number}`}
          </title>
          {/*
            The document set, and only it. This is what makes the page a document rather
            than a screen: a browser in dark mode cannot invert it, because `color-scheme`
            on the pages below pins it, and nothing here can accidentally follow the app,
            because no theme token is in scope to follow.
          */}
          <style innerHTML={unsafeHTML(DOC_TOKENS_CSS + SHEET_CSS)} />
        </head>
        <body>
          {pages.map((page, index) => (
            <div class="page" key={index}>
              <div
                style={{
                  color: INK,
                  display: 'flex',
                  /* Fills the page's column so the auto margins below have slack to eat. */
                  flexDirection: 'column',
                  flexGrow: 1,
                  fontFamily: 'var(--doc-font-family)',
                  fontSize: '10pt',
                  /* The column declares the zero rather than leaving it to the browser, so
                     everything that sets no tracking of its own — the continuation header
                     among them — inherits a step of the scale instead of a default. */
                  letterSpacing: 'var(--doc-tracking-normal)',
                  /* Positioned so the column paints over the mark hanging behind it: the
                     mark is absolute, and an absolutely positioned box outranks static
                     content whatever the order in the tree. */
                  position: 'relative',
                  width: COLUMN_PT,
                  zIndex: 1,
                }}
              >
                {index > 0 ? (
                  continuationHeader(invoice, index + 1, pages.length)
                ) : (
                  <>
                    {/* Title and number, over the heavy rule that opens the document. */}
                    <table role="presentation" style={{ ...TABLE_RESET, width: COLUMN_PT }}>
                      <tr>
                        <td
                          style={{
                            fontSize: '21pt',
                            fontWeight: 'bold',
                            letterSpacing: 'var(--doc-tracking-tight)',
                          }}
                        >
                          {documentHeading(invoice)}
                        </td>
                        <td
                          style={{
                            fontSize: '16.5pt',
                            fontWeight: 'bold',
                            letterSpacing: 'var(--doc-tracking-tight)',
                            textAlign: 'right',
                          }}
                        >
                          {/*
                            The place for the number says what is in it, and nothing else.
                            Marking the document is the mark's job, and `--doc-mark` stands
                            on a page at most once — a second red word up here would stop
                            being a marking and start being decoration (`02 Zkouška tvar a doklad - doklad` 05).
                          */}
                          {invoice.number === null ? (
                            <span style={{ color: MUTED }}>{NO_NUMBER}</span>
                          ) : (
                            `č. ${invoice.number}`
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td
                          colSpan={2}
                          style={{
                            borderBottom: `1.5pt solid ${INK}`,
                            fontSize: 0,
                            lineHeight: 0,
                            paddingTop: '9pt',
                          }}
                        >
                          &nbsp;
                        </td>
                      </tr>
                    </table>

                    {/*
                      The number of the invoice this corrects, and not its date: the document
                      keeps the number and nothing else of the original, and the customer finds
                      the date by the number (`27 Doklad - mezní stavy` 9d case 7). The reason needs no row
                      of its own — it is the description of the one line below.
                    */}
                    {invoice.corrects === null ? null : (
                      <table
                        role="presentation"
                        style={{ ...TABLE_RESET, marginTop: '9pt', width: COLUMN_PT }}
                      >
                        <tr>
                          <td style={{ ...PANEL_LABEL, width: '1%' }}>K faktuře:</td>
                          <td>{invoice.corrects.number}</td>
                        </tr>
                      </table>
                    )}

                    {/* Supplier and customer, side by side and the same size. */}
                    <table
                      role="presentation"
                      style={{ ...TABLE_RESET, marginTop: '22pt', width: COLUMN_PT }}
                    >
                      <tr style={{ verticalAlign: 'top' }}>
                        <td style={{ paddingRight: '33pt', width: '257pt' }}>
                          <div style={SECTION_LABEL}>Dodavatel</div>
                          <div style={PARTY_NAME}>{supplier.name}</div>
                          <div style={PARTY_ADDRESS}>
                            {supplier.street === '' ? null : <div>{supplier.street}</div>}
                            {supplierCity === '' ? null : <div>{supplierCity}</div>}
                          </div>
                          {supplier.ico === '' ? null : (
                            <div style={{ ...PARTY_FIELD, paddingTop: '8pt' }}>
                              <span style={{ color: MUTED }}>IČO:</span> {supplier.ico}
                            </div>
                          )}
                          {supplier.email === '' ? null : (
                            <div style={PARTY_FIELD}>
                              <span style={{ color: MUTED }}>E‑mail:</span> {supplier.email}
                            </div>
                          )}
                          {supplier.web === '' ? null : (
                            <div style={PARTY_FIELD}>
                              <span style={{ color: MUTED }}>Web:</span> {supplier.web}
                            </div>
                          )}
                        </td>
                        <td style={{ width: '258pt' }}>
                          <div style={SECTION_LABEL}>Odběratel</div>
                          <div style={PARTY_NAME}>{customer.name}</div>
                          <div style={PARTY_ADDRESS}>
                            {customer.street === '' ? null : <div>{customer.street}</div>}
                            {customerCity === '' ? null : <div>{customerCity}</div>}
                          </div>
                          {customer.identificationNumber === '' ? null : (
                            <div style={{ ...PARTY_FIELD, paddingTop: '8pt' }}>
                              <span style={{ color: MUTED }}>IČO:</span>{' '}
                              {customer.identificationNumber}
                            </div>
                          )}
                          {customer.taxNumber === '' ? null : (
                            <div style={PARTY_FIELD}>
                              <span style={{ color: MUTED }}>DIČ:</span> {customer.taxNumber}
                            </div>
                          )}
                        </td>
                      </tr>
                    </table>

                    {/*
                      Payment details and dates, in one tinted panel.

                      `borderCollapse: 'separate'` against the reset, and it is the whole
                      reason this panel looks right: in the collapsed model a table's borders
                      belong to its cells, and `border-radius` does not reach them. The fill
                      rounds, the hairline stays square, and the two corners disagree by the
                      whole radius — visible on the sheet, and the one place on the document
                      where a border and a radius meet. `border-spacing` comes from the reset
                      as 0, so the separated model costs no space.
                    */}
                    <table
                      class="pay-band"
                      role="presentation"
                      style={{
                        ...TABLE_RESET,
                        backgroundColor: marked ? undefined : PANEL,
                        border: `0.75pt solid ${LINE_SOFT}`,
                        borderCollapse: 'separate',
                        borderRadius: RADIUS,
                        fontSize: '10pt',
                        marginTop: '22pt',
                        width: COLUMN_PT,
                      }}
                    >
                      <tr style={{ verticalAlign: 'top' }}>
                        {isDecrease ? null : (
                          <td style={{ padding: '13pt 16pt', width: '257pt' }}>
                            <table role="presentation" style={TABLE_RESET}>
                              {supplier.accountNumber === '' ? null : (
                                <tr>
                                  <td style={{ ...PANEL_LABEL, paddingBottom: '5pt' }}>
                                    Číslo účtu:
                                  </td>
                                  <td
                                    style={{
                                      fontWeight: 'bold',
                                      paddingBottom: '5pt',
                                    }}
                                  >
                                    {supplier.accountNumber}
                                  </td>
                                </tr>
                              )}
                              {supplier.iban === '' ? null : (
                                <tr>
                                  <td style={{ ...PANEL_LABEL, paddingBottom: '5pt' }}>IBAN:</td>
                                  <td style={{ paddingBottom: '5pt' }}>{supplier.iban}</td>
                                </tr>
                              )}
                              <tr>
                                <td style={PANEL_LABEL}>Variabilní symbol:</td>
                                <td>
                                  {symbol === null ? (
                                    <span style={{ color: MUTED }}>přidělí se při vystavení</span>
                                  ) : (
                                    <b>{symbol}</b>
                                  )}
                                </td>
                              </tr>
                            </table>
                          </td>
                        )}
                        <td
                          style={
                            isDecrease
                              ? { padding: '13pt 16pt' }
                              : { padding: '13pt 16pt 13pt 0', width: '258pt' }
                          }
                        >
                          <table role="presentation" style={TABLE_RESET}>
                            <tr>
                              <td style={{ ...PANEL_LABEL, paddingBottom: '5pt' }}>
                                Datum vystavení:
                              </td>
                              <td style={{ paddingBottom: '5pt' }}>
                                {formatDate(invoice.issueDate)}
                              </td>
                            </tr>
                            {isDecrease ? null : (
                              <tr>
                                <td style={{ ...PANEL_LABEL, paddingBottom: '5pt' }}>
                                  Datum splatnosti:
                                </td>
                                {/*
                                  A term nobody waits out: money that changes hands at
                                  the counter is due the moment the paper is. The row
                                  stays and says when rather than going, so the grid
                                  keeps its shape — `9d`, case 10.
                                */}
                                <td style={{ fontWeight: 'bold', paddingBottom: '5pt' }}>
                                  {dueDateOnDocument(invoice)}
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td style={PANEL_LABEL}>Způsob úhrady:</td>
                              <td>{paymentOnDocumentLabel(invoice.payment)}</td>
                            </tr>
                            {/*
                              Only when there is one. A blank row labelled "Číslo objednávky"
                              on an invoice nobody ordered is a question the reader cannot
                              answer, and most of what this association bills is not ordered.
                            */}
                            {invoice.orderNumber === '' ? null : (
                              <tr>
                                <td style={{ ...PANEL_LABEL, paddingTop: '5pt' }}>
                                  Číslo objednávky:
                                </td>
                                <td style={{ paddingTop: '5pt' }}>{invoice.orderNumber}</td>
                              </tr>
                            )}
                          </table>
                        </td>
                      </tr>
                    </table>
                  </>
                )}

                {page.broughtForward === null
                  ? null
                  : carriedTotal(
                      `Převod ze strany ${index}`,
                      page.broughtForward,
                      '10.5pt 0 1.5pt',
                    )}

                {page.items.length === 0 ? null : itemsTable(invoice, page.items, index === 0)}

                {page.carriedForward === null
                  ? null
                  : carriedTotal(`Převod na stranu ${index + 2}`, page.carriedForward, '9pt 0 0')}

                {index < pages.length - 1 ? null : (
                  <>
                    {/*
                      The steps between the items and the figure under the rule, and only
                      the steps a given invoice actually takes — `9d` cases 5 and 6.

                      An invoice that rounds to nothing and has taken no money shows none of
                      them: the sum of the items and the amount due are the same figure, and
                      printing it twice under two different names says nothing. Any step at
                      all brings "Součet položek" with it, because a deduction needs the
                      figure it is deducted from.
                    */}
                    {rounding === 0 && paid.length === 0 ? null : (
                      <table
                        role="presentation"
                        style={{ ...TABLE_RESET, marginTop: '6pt', width: COLUMN_PT }}
                      >
                        <tr>
                          <td style={{ ...BODY_CELL, textAlign: 'right' }}>Součet položek</td>
                          <td
                            style={{
                              ...BODY_CELL,
                              textAlign: 'right',
                              width: AMOUNT_COLUMN_PT,
                            }}
                          >{`${formatAmount(sumItems(invoice.items))} ${CURRENCY_LABEL}`}</td>
                        </tr>
                        {rounding === 0 ? null : (
                          <tr>
                            <td style={{ ...BODY_CELL, textAlign: 'right' }}>Zaokrouhlení</td>
                            <td style={{ ...BODY_CELL, textAlign: 'right' }}>
                              {`${formatDifference(rounding, formatAmount)} ${CURRENCY_LABEL}`}
                            </td>
                          </tr>
                        )}
                        {/*
                          One row per payment with its own date, rather than one summed row:
                          two payments from two days have no single date to carry, and the
                          date is what makes the deduction checkable against a bank statement.
                          The method is not here — the strip's "Způsob úhrady" answers that,
                          and these rows are about money, not about the way it travelled.
                        */}
                        {paid.map((payment) => (
                          <tr key={payment.id}>
                            <td style={{ ...BODY_CELL, textAlign: 'right' }}>
                              Uhrazeno {formatDate(payment.on)}
                            </td>
                            <td style={{ ...BODY_CELL, textAlign: 'right' }}>
                              {`${formatSigned(-payment.amount, formatAmount)} ${CURRENCY_LABEL}`}
                            </td>
                          </tr>
                        ))}
                      </table>
                    )}

                    {/* The total, under the document's second heavy rule. */}
                    <table role="presentation" style={{ ...TABLE_RESET, width: COLUMN_PT }}>
                      <tr>
                        {/*
                          The label spans the first four columns: on its own the narrow
                          "Cena / MJ" column would wrap it onto two lines.
                        */}
                        <td
                          style={{
                            borderTop: `1.5pt solid ${INK}`,
                            fontSize: '13pt',
                            fontWeight: 'bold',
                            padding: '11pt 20pt 0 0',
                            textAlign: 'right',
                            verticalAlign: 'bottom',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {/*
                            Two labels, and the switch is whether any money has arrived —
                            not whether the remainder is zero. Against a part payment
                            "Celkem" is already untrue: what stands under the rule is the
                            difference, not the sum.
                          */}
                          {isDecrease
                            ? 'Celkem k dobru'
                            : paid.length === 0
                              ? 'Celkem k úhradě'
                              : 'Zbývá k úhradě'}
                        </td>
                        <td
                          style={{
                            borderTop: `1.5pt solid ${INK}`,
                            fontSize: '19.5pt',
                            fontWeight: 'bold',
                            letterSpacing: 'var(--doc-tracking-tight)',
                            padding: `11pt ${CELL_GUTTER_PT}pt 0`,
                            textAlign: 'right',
                            verticalAlign: 'bottom',
                            whiteSpace: 'nowrap',
                            width: AMOUNT_COLUMN_PT,
                          }}
                        >
                          {formatSigned(due, formatAmount)} {CURRENCY_LABEL}
                        </td>
                      </tr>
                    </table>

                    <div
                      style={{
                        color: BODY,
                        fontSize: '9.75pt',
                        lineHeight: 1.6,
                        marginTop: '20pt',
                      }}
                    >
                      {/*
                        The other half of 9d's eighth case: the ražba says the document is
                        void, this says since when. Set in the sheet's third grey rather than
                        in `--doc-mark`, because the marking is the stamp and the mark colour
                        appears on a page exactly once (`02 Zkouška tvar a doklad - doklad` 05).
                      */}
                      {!isCancelled || invoice.cancelledOn === null ? null : (
                        <div style={{ color: MUTED }}>
                          Stornováno {formatDate(invoice.cancelledOn)}
                        </div>
                      )}
                      <div>{vatNote}</div>
                      {invoice.note === '' ? null : (
                        <div>
                          <span style={{ color: MUTED }}>Poznámka:</span> {invoice.note}
                        </div>
                      )}
                      {/* Last of the block, which is where 6c lists it: after the notes and
                          above the band. Only the slot is set bold — the rest of the
                          sentence is ordinary prose and `9d` case 10 draws it as such. */}
                      {sentence === null ? null : (
                        <div>
                          {sentence.opening} <b>{sentence.state}</b> {sentence.closing}
                        </div>
                      )}
                    </div>

                    {/* QR payment, level with the issuer, so the page ends on one band. The
                        foot reads prose on the left and money on the right, which is what puts
                        the code under the total rather than beside the issuer: it is a shortcut
                        to paying the amount, not a second listing of the bank details
                        (`27 Doklad` 6e). A sheet with no code leaves the right side empty and
                        the band where it always is.

                        The wrapper carries the spacing rather than the table: a collapsed
                        border model drops padding on the table box, so a gap written there is
                        no gap at all. Its auto margin is what pushes the band to the foot of
                        the sheet, and the padding is the least it may sit below whatever ends
                        the invoice. */}
                    <div style={{ marginTop: 'auto', paddingTop: '27pt' }}>
                      <table
                        class="sign-band"
                        role="presentation"
                        style={{ ...TABLE_RESET, width: COLUMN_PT }}
                      >
                        <tr style={{ verticalAlign: 'bottom' }}>
                          {/* Three stages and the last is nothing — see `showsSignStrip`. The
                              cell stays so the row keeps its shape beside the QR square; what
                              goes is everything in it, and `signBandPt` stops reserving the
                              height to match. */}
                          <td style={{ width: `${SIGN_CELL_PT}pt` }}>
                            {!signStrip ? null : (
                              <>
                                {signatureSrc === null ? null : (
                                  <div style={{ paddingBottom: '4pt' }}>
                                    <img
                                      alt="Podpis"
                                      src={signatureSrc}
                                      style={{
                                        maxHeight: `${SIGNATURE_BOX_PT.height}pt`,
                                        maxWidth: `${SIGNATURE_BOX_PT.width}pt`,
                                      }}
                                    />
                                  </div>
                                )}
                                <div style={{ fontSize: '9.75pt' }}>
                                  <span style={{ color: MUTED }}>{invoice.issuerLabel}:</span>{' '}
                                  <b>{invoice.issuedBy}</b>
                                </div>
                              </>
                            )}
                          </td>
                          <td />
                          {/* The cell is the square's own 78pt rather than anything wider, so the
                              block ends at the margin without an alignment to carry it: the code
                              is an image and the placeholder a table, and the one property that
                              would move both is a margin this converter need not honour. */}
                          <td style={{ width: '78pt' }}>
                            {!showsQrBlock ? null : (
                              <>
                                <div style={SECTION_LABEL}>QR platba</div>
                                {qrCodeDataUrl === null ? (
                                  <table
                                    role="presentation"
                                    style={{ ...TABLE_RESET, ...QR_PLACEHOLDER }}
                                  >
                                    <tr>
                                      {/* Broken by hand rather than left to wrap: at 78 pt the
                                          sentence fits on one line and runs the square's full
                                          width, where `9d` sets it over two. Two short lines
                                          centred in a square read as air around the promise. */}
                                      <td style={QR_PLACEHOLDER_CELL}>
                                        Doplní se při
                                        <br />
                                        vystavení
                                      </td>
                                    </tr>
                                  </table>
                                ) : (
                                  <img
                                    alt="QR kód pro platbu"
                                    height="104"
                                    src={qrCodeDataUrl}
                                    width="104"
                                  />
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      </table>
                    </div>
                  </>
                )}

                {pageFooter(invoice, index + 1, pages.length, draftSheet)}
              </div>
              {/* Every page, not only the first: a sheet lifted off the pile on its own has
                  to say what it is, the same reason the footer names the document. */}
              {!marked
                ? null
                : documentMark(draftSheet ? 'KONCEPT' : 'STORNO', draftSheet ? 0.14 : 0.4)}
            </div>
          ))}
        </body>
      </html>
    )
  }
}

import { renderToString } from 'remix/component/server'

import type { Invoice } from '../../domain/invoice.ts'
import { hasPaymentQrCode, paymentSentence } from '../../domain/invoice.ts'
import { paymentLines } from '../../domain/invoice-email.ts'

/**
 * The message the customer actually receives.
 *
 * `8a` draws it and its rules are about mail clients rather than taste: 600 px, one
 * column of tables, no background on `body`, and every style inline — a stylesheet is
 * stripped by most of them and a background on `body` is ignored by the rest.
 *
 * ## Why the figures are in the body and not only in the PDF
 *
 * `8a` gives the reason and it is worth keeping written down: *"účetní často platí bez
 * otevření PDF."* Somebody paying from their banking app wants the account number, the
 * variable symbol and the amount in front of them; making them open an attachment to find
 * what to type is how an invoice gets paid late or with the wrong symbol.
 *
 * ## What comes from the frozen issuer
 *
 * The footer, the VAT note and our own name come off `invoice.issuer`, not off today's
 * settings — the same copy the document was printed from. Re-sending a two-year-old
 * invoice then says what that invoice said, rather than what the association looks like
 * now.
 *
 * ## Which palette these literals are copied from
 *
 * The **document's**, not the app's. A mail is a covering letter to the invoice — it exists
 * only when one is sent, carries its PDF, and is set on what `02 Zkouška tvar a doklad - doklad` 05 calls the
 * letterhead. So every colour here is a `--doc-*` value written out by hand, because mail
 * clients support neither stylesheets nor custom properties, and each one names its token
 * in a comment so the next sweep does not have to guess the family.
 *
 * Guessing would be wrong more often than right: four of these five values also exist in the
 * app's charcoal ramp, and the two sets part without warning — `--doc-line` stayed at
 * `#e2ebf3` on 13 Aug 2026 while `charcoal-200` moved to `#e4eaf4`. `tokens.test.ts` holds the
 * map and fails when a literal here drifts from the token it copies.
 *
 * The panel's corner is the one measurement copied the same way, and it changes unit on the
 * way: the paper rounds in points and a mail is set in pixels, so `--doc-radius` 6 pt is
 * written here as the 8 px it is. It stays out of the map, which is about colours the paper
 * and the mail could confuse for the app's — one length is not a set.
 */

/** `8a`: one column, this wide, and nothing outside it. */
const WIDTH = '600px'

const TEXT = {
  /* --doc-ink */
  color: '#1a1d24',
  /* --doc-font-family */
  fontFamily: 'Arial, Helvetica, sans-serif',
} as const

const PARAGRAPH = {
  ...TEXT,
  fontSize: '14px',
  lineHeight: 1.65,
  margin: '0 0 16px',
} as const

/*
 * The family is repeated rather than inherited. Mail clients strip a stylesheet and some
 * of them reset table cells, so a cell that does not name its own font gets the client's
 * default — which is how half a payment block ends up in a serif nobody chose.
 */
const PANEL_LABEL = {
  /* --doc-ink-soft */
  color: '#6b7280',
  fontFamily: TEXT.fontFamily,
  fontSize: '13.5px',
} as const

const PANEL_VALUE = { ...TEXT, fontSize: '13.5px' } as const

/**
 * The blocks the template adds under the message: the QR note, the payment note, the
 * signature. `8a` sets them a step smaller and a step tighter than what the person wrote —
 * 1.6 against the message's 1.65 — so the letter stays the thing being read and the template's
 * additions sit under it rather than beside it.
 */
const SECONDARY_PARAGRAPH = {
  ...PARAGRAPH,
  /* --doc-ink-body */
  color: '#4b5563',
  fontSize: '13.5px',
  lineHeight: 1.6,
  margin: '0 0 20px',
} as const

/**
 * The message's half of `9d` case 10's sentence: what **this** surface is missing, which is
 * three things more than the sheet. `8a` says the sheet keeps the account number because its
 * panel is read as a grid, and that the message cannot, because a line in a message is an
 * invitation — so the two halves name different absences and are written apart.
 */
const NO_PAYMENT_DETAILS_SENTENCE =
  'Zpráva proto nenese číslo účtu, variabilní symbol ani QR kód — není kam ani proč posílat platbu.'

/**
 * The invitation to reply. The non-breaking hyphen in *e‑mail* is set for this body, a
 * typeset block 600 px wide where the word genuinely breaks.
 */
const REPLY_INVITATION = 'Kdyby cokoli nesedělo, stačí odpovědět na tento e‑mail.'

function signatureLines(invoice: Invoice): string[] {
  let { supplier } = invoice.issuer
  let below = [supplier.name, supplier.web].filter((part) => part !== '').join(' · ')

  return [invoice.issuedBy, below].filter((line) => line !== '')
}

/**
 * The grey strip at the very bottom: who we are on paper.
 *
 * Registration and the VAT sentence only. Both are conditional on the issuer carrying
 * them, which is the point the design makes about a VAT payer — that sentence has to
 * disappear for one, and a legal form without a register entry has no first line either.
 *
 * The association's own closing line is **not** here. `8a` puts it in the body, under
 * the invitation to reply, where it reads as something a person wrote; down here it
 * would join the small print nobody reads.
 */
function footerLines(invoice: Invoice): string[] {
  let { supplier, vatNote } = invoice.issuer

  return [supplier.registration, vatNote].filter((line) => line !== '')
}

export type EmailBodyRequest = {
  invoice: Invoice
  /**
   * Absolute URL of the mark above the message, or absent for no mark at all.
   *
   * A **PNG**, and that is not a detail: the association's logo is an SVG, and neither
   * Gmail nor Outlook renders one — an `<img>` pointing at it leaves an empty frame
   * exactly where the mark was meant to be. `8a` also makes it the *only* image in the
   * message and says nothing may depend on it, because clients block images by default;
   * hence the alt text and the fixed box, so a blocked logo costs a word, not a layout.
   */
  logoUrl?: string
  /** What the person wrote, or what the template filled in — `8b`'s *Zpráva*. */
  message: string
  /** Heading above the message. The subject, without the supplier's name after it. */
  title: string
}

export async function renderInvoiceEmailBody(request: EmailBodyRequest): Promise<string> {
  let { invoice, logoUrl, message, title } = request

  let lines = paymentLines(invoice)
  let signature = signatureLines(invoice)
  let footer = footerLines(invoice)
  /*
   * The sentence is a claim about the attachment, so it asks the very predicate the
   * attachment was rendered from. `8a` conditions it on the `9a` switch and on payment
   * by cash or card, and both live in there.
   */
  let showQr = hasPaymentQrCode(invoice)
  /*
   * The shared half, word for word what the sheet prints — `8a` sets the whole of it bold,
   * where the sheet emphasises the slot alone.
   */
  let sentence = paymentSentence(invoice)
  let paymentNote =
    sentence === null ? null : `${sentence.opening} ${sentence.state} ${sentence.closing}`

  /*
   * Tables rather than anything else, and every rule inline. This is the same 2005 HTML
   * the printable document is written in and for a neighbouring reason: there the target
   * is Google's converter, here it is Outlook, and neither has heard of flexbox.
   */
  let html = await renderToString(
    <table
      cellPadding="0"
      cellSpacing="0"
      role="presentation"
      style={{ borderCollapse: 'collapse', width: WIDTH }}
    >
      <tr>
        <td style={{ padding: '0 0 22px' }}>
          {logoUrl === undefined ? null : (
            <img
              alt={invoice.issuer.supplier.name}
              height="26"
              src={logoUrl}
              style={{ display: 'block', marginBottom: '22px' }}
              width="26"
            />
          )}

          {/*
            `8a` sets the heading at 19/1.3 with the tracking a display size takes. `bold`
            rather than the drawing's 600: the drawing is in Inter and the mail is in Arial,
            which has two weights — asking for 600 there gets 400 back, or a synthesised face
            in the clients that fake it.
          */}
          <div
            style={{
              ...TEXT,
              fontSize: '19px',
              fontWeight: 'bold',
              letterSpacing: '-0.02em',
              lineHeight: 1.3,
              paddingBottom: '12px',
            }}
          >
            {title}
          </div>

          {message.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index} style={PARAGRAPH}>
              {paragraph.split('\n').map((part, line) => (
                <>
                  {line === 0 ? null : <br />}
                  {part}
                </>
              ))}
            </p>
          ))}

          {/*
            The figures, tinted so they read as a block rather than as more prose — and the
            tint is what does that work, which is why the rounding below may fail without
            costing anything. `8a`.

            Two tables, because `8a` measures two things a grid keeps apart and a single table
            cannot: the block's inset of 16 and the 8 between rows. On one table both hang off
            the same cell padding, so either the inset is right and the rows are twice as far
            apart, or the rows are right and the block is tight — which is what it was.

            The outer cell therefore carries the inset, the tint and the rounding, and the
            inner rows carry only half the gap each. Nested tables are the one construction
            Outlook has never got wrong.
          */}
          <table
            cellPadding="0"
            cellSpacing="0"
            role="presentation"
            style={{ borderCollapse: 'collapse', margin: '0 0 18px', width: '100%' }}
          >
            <tr>
              <td
                style={{
                  /* --doc-panel */
                  backgroundColor: '#f8fafb',
                  /* --doc-radius 6pt */
                  borderRadius: '8px',
                  padding: '16px 18px',
                }}
              >
                <table
                  cellPadding="0"
                  cellSpacing="0"
                  role="presentation"
                  style={{ borderCollapse: 'collapse', width: '100%' }}
                >
                  {lines.map((line) => (
                    <tr key={line.label}>
                      <td style={{ ...PANEL_LABEL, padding: '4px 18px 4px 0' }}>{line.label}:</td>
                      <td style={{ ...PANEL_VALUE, padding: '4px 0' }}>{line.value}</td>
                    </tr>
                  ))}
                </table>
              </td>
            </tr>
          </table>

          {showQr ? (
            <p style={SECONDARY_PARAGRAPH}>QR kód pro platbu je na faktuře v příloze.</p>
          ) : null}

          {paymentNote === null ? null : (
            <p style={SECONDARY_PARAGRAPH}>
              <strong>{paymentNote}</strong> {NO_PAYMENT_DETAILS_SENTENCE}
            </p>
          )}

          {/* `8a` opens a wider gap under the last thing a person says than between their own
              paragraphs, so the signature reads as signed rather than as one more line. */}
          <p style={{ ...PARAGRAPH, margin: '0 0 20px' }}>
            {REPLY_INVITATION}
            {invoice.issuer.footer === '' ? null : (
              <>
                <br />
                {invoice.issuer.footer}
              </>
            )}
          </p>

          <p style={{ ...SECONDARY_PARAGRAPH, margin: 0 }}>
            {signature.map((line, index) => (
              <>
                {index === 0 ? null : <br />}
                {line}
              </>
            ))}
          </p>

          {footer.length === 0 ? null : (
            <div
              style={{
                /* --doc-line */
                borderTop: '1px solid #e2ebf3',
                /* --doc-ink-soft */
                color: '#6b7280',
                fontFamily: TEXT.fontFamily,
                fontSize: '11px',
                lineHeight: 1.6,
                marginTop: '26px',
                paddingTop: '12px',
              }}
            >
              {footer.map((line, index) => (
                <>
                  {index === 0 ? null : <br />}
                  {line}
                </>
              ))}
            </div>
          )}
        </td>
      </tr>
    </table>,
  )

  return html
}

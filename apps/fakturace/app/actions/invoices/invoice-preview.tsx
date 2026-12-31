import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { PAGE, PHONE, PHONE_PAGE } from '@vednemesicnik/ui/public/page-column.ts'
import { TALLEST_FAILURE_TOAST, TOAST_ROOM } from '@vednemesicnik/ui/public/toast-room.ts'

import type { CustomerDelivery } from '../../domain/customer.ts'
import { currentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { awaitsHandover, invoiceState } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import type { Crumb } from '../../ui/breadcrumbs/component.tsx'
import { Breadcrumbs } from '../../ui/breadcrumbs/component.tsx'
import { Document } from '../../ui/document.tsx'
import { HandoverBand } from './detail/band.tsx'
import { invoiceActions, offersRemember, printHref } from '../../ui/invoice-actions.ts'
import { PrimaryActionButton } from '../../ui/primary-action/component.tsx'
import { secondaryButton } from '../../ui/public/button.ts'
import { StatusTag } from '../../ui/status-chip.tsx'
import { isDraftSheet, NO_NUMBER, paginateSheet } from './invoice-sheet-pages.ts'
import { PrintSheetButton } from './public/print-sheet-button.tsx'
import { SheetFrame } from './sheet-frame.tsx'
import { OldLook } from '../../ui/old-look/component.tsx'

/**
 * The screen the invoice is looked at on: an ordinary app page with a document in it.
 *
 * It is the app side of the boundary `02 Zkouška tvar a doklad - doklad` 06 draws. Everything here reads
 * app tokens and uses app components, because the paper is a separate document that
 * cannot see any of them — `invoice-sheet.tsx` is handed `--doc-*` and nothing else, and
 * `SheetFrame` is what holds it.
 *
 * **No `Layout`.** A4 at 100 % is 794 px and the panel takes 212 px, which on a 1280 px
 * laptop leaves nothing for the scale, a second page and a scrollbar. The way back is the
 * breadcrumb instead, per `Adresy a routování 10a` — so there is no *Zpět na přehled* beside it, since
 * two ways back are not twice as good.
 */

/* The page's own edges are the toast's alone, which stands off them; the bar and the desk run to
   the window's. */
const mainStyle = css({
  display: 'flex',
  flexDirection: 'column',
  paddingInline: `${PAGE.inline}px`,
  [PHONE]: { paddingInline: `${PHONE_PAGE.inline}px` },
  '@media print': { paddingInline: 0 },
  ...TOAST_ROOM,
})

const fullWidthStyle = css({
  marginInline: `-${PAGE.inline}px`,
  [PHONE]: { marginInline: `-${PHONE_PAGE.inline}px` },
  '@media print': { marginInline: 0 },
})

export type InvoicePreviewProps = {
  /**
   * How the customer's card says their invoices leave, or null where there is no card.
   *
   * The one thing the bar needs that the invoice cannot answer: `5d`'s *Zapamatovat*
   * row is drawn only where it differs from this document's own delivery, so a screen
   * without it would offer to remember what is already remembered.
   */
  customerDelivery: CustomerDelivery | null
  /** The dialog over the page, at an address of its own. */
  dialog?: RemixNode
  invoice: Invoice
  /**
   * Whether the print dialog opens by itself, because that is what brought the reader here.
   *
   * `5d`'s *Vystavit a vytisknout* issues and lands on this screen with the dialog open — the
   * landing is the act finishing, not an invitation to press *Tisknout* again.
   */
  printOnArrival: boolean
  /** The sheet's whole document — see `renderInvoiceSheetHtml`. */
  sheetHtml: string
  today: Temporal.PlainDate
}

/*
 * The desk, and the page that scrolls: the window is the scroll container, the frame under
 * the bar is as tall as the whole document, and the bar stays at the top while the sheet
 * moves under it.
 *
 * It has no way into a printed invoice — printing goes through the frame's own window, and
 * this document is not in it — so the rule below is not for the mechanism. Once
 * `PrintSheetButton` has hydrated it takes Ctrl+P and prints the frame instead; until then,
 * and with no script at all, this is what keeps the desk off the paper.
 */
const screenStyle = css({
  background: 'var(--color-surface)',
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100vh',

  '@media print': {
    background: 'none',
    minHeight: 0,
  },
})

/**
 * The bar, kept at the top of the window while the sheet moves under it — the way back and
 * the way to print are needed on page two as much as on page one.
 *
 * It carries the trail, the doklad's name, its state and the acts available on it, which is the
 * whole of this screen that is not the paper. It stands in the `<main>`, since the page's `<h1>`
 * is in it.
 *
 * It sticks without the panel's `alignSelf: start` (`app/ui/panel/component.tsx`): that one
 * frees a *grid* item stretched to its row, and a column flex item is already its content's
 * height on the main axis.
 *
 * The `z-index` holds off the frame below, which is `position: relative` — so the paper and
 * the page seams drawn over it are positioned boxes later in the tree, and between two of
 * those at `z-index: auto` the later one paints on top. `1` is enough: the
 * page's toast is the only other thing stacked here, and it stands above the bar.
 */
/* The band sits between the bar and the sheet, on the sheet's own width of desk, and is never
   printed — it talks to the person holding the paper, not to the paper. */
const handoverStyle = css({
  padding: '16px 20px 0',

  '@media print': {
    display: 'none',
  },
})

const barStyle = css({
  alignItems: 'flex-start',
  background: 'var(--color-surface-raised)',
  borderBottom: '1px solid var(--color-divider)',
  display: 'flex',
  gap: '14px',
  padding: '13px 20px 12px',
  position: 'sticky',
  top: 0,
  zIndex: 1,

  '@media print': {
    display: 'none',
  },
})

const headingRowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  margin: '2px 0 1px',
})

const headingStyle = css({
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-md)',
  margin: 0,
})

const subtitleStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '8px',
  marginLeft: 'auto',
})

/**
 * What the bar says under the invoice's name: whether the work is saved, and nothing else.
 *
 * `6d` — it is the one thing the bar knows and the sheet does not, which is why the bar
 * may carry it at all. A doklad with a number is issued, so its saved-ness is settled and
 * the line is not drawn: an empty one would leave its gap in `barStyle`'s `gap`.
 */
function subtitleFor(invoice: Invoice): string | null {
  return invoice.number === null ? 'Uloženo. Číslo dostane při vystavení.' : null
}

export function InvoicePreviewPage(handle: Handle<InvoicePreviewProps>) {
  return () => {
    let { customerDelivery, dialog, invoice, printOnArrival, sheetHtml, today } = handle.props

    /* The document's name as the sheet says it (`6d`, case 11), so the screen and the
       paper under it cannot call the same doklad two things. */
    let title = invoice.number === null ? `Faktura ${NO_NUMBER}` : `Faktura ${invoice.number}`
    let subtitle = subtitleFor(invoice)

    /*
     * `7d` governs this bar as well as the detail's header, and the point of reading it
     * from `invoiceActions` is that the two cannot answer differently. Which states ask for
     * nothing is that table's answer, not a list kept here — a copy of it would be one more
     * place to fall out of date, which is the divergence this bar exists to close.
     */
    let { primary } = invoiceActions(invoice, today, 'preview')
    let filed = currentVersion(invoice.versions) !== null
    /* `6d`: on a paper invoice the state's *Vytisknout* and the sheet's *Tisknout* are one act, so
       the print button moves to the right and becomes the primary rather than standing twice. */
    let printsAsPrimary = primary?.href === printHref(invoice.id)

    /*
     * `Adresy a routování 10a` builds the trail from the segments that are themselves a screen, and puts
     * the document's identity between the section and the step — *„identita je výrok
     * o dokladu, ne o formuláři"*. Every preview therefore has that middle segment: under
     * this screen there is always a stored doklad, with a detail to go back to and a name
     * on it. A doklad with no number is called *Koncept* there, and 10a's *„jeden název na
     * jeden cíl"* is why this screen does not get to pick a second one.
     */
    let crumbs: Crumb[] = [
      { href: routes.invoices.index.href(), label: 'Faktury vydané' },
      {
        href: routes.invoices.detail.href({ id: invoice.id }),
        label: invoice.number ?? 'Koncept',
      },
      { label: 'Náhled' },
    ]

    return (
      <Document title={title}>
        <main inert={dialog === undefined ? undefined : true} mix={mainStyle}>
          <div mix={fullWidthStyle}>
            <OldLook>
              <div mix={screenStyle}>
                <header mix={barStyle}>
                  <div>
                    <Breadcrumbs crumbs={crumbs} />
                    <div mix={headingRowStyle}>
                      <h1 mix={headingStyle}>{title}</h1>
                      {/* The state, without the line the list puts under it: the bar has room
                      for the fact. `6d` gives every preview a tag, because under every one
                      of them is a doklad. */}
                      <StatusTag state={invoiceState(invoice, today)} />
                    </div>
                    {subtitle === null ? null : <div mix={subtitleStyle}>{subtitle}</div>}
                  </div>

                  {/*
                   * `6a`: two things and no more — what can be done with the sheet you are
                   * looking at, then the one action the state is asking for. *Tisknout* draws
                   * the sheet from today's data; *Stáhnout PDF* hands over the file written at
                   * issue. Two different documents, which is why both may stand here and why
                   * only one of them says PDF.
                   *
                   * No *Zpět na doklad* among them, in any state: the breadcrumb goes to the
                   * same place, and a named back button beside it is a second name for one
                   * target (`Adresy a routování 10a`, and the notes under `6a` and `6d` say it outright).
                   * No act of the form either — `7d` — since the values reaching this screen
                   * are saved before it opens.
                   *
                   * Named as a group, per `04 Navigace a hlášky`: *„Skupina akcí v liště náhledu se jmenuje
                   * Akce s dokladem"* — acts on the doklad, not on the view of it, which is why the
                   * name says nothing about the náhled. *Doklad* rather than *faktura* because the
                   * bar stands over a corrective document too. It also says nothing about how many
                   * there are: in the closing states the group shrinks to *Tisknout · Stáhnout PDF*
                   * and the name still holds.
                   */}
                  <div aria-label="Akce s dokladem" mix={actionsStyle} role="group">
                    {printsAsPrimary ? null : <PrintSheetButton onArrival={printOnArrival} />}
                    {/* A draft has no filed version, so there is nothing to hand over — and
                    `03 Základ a vstupy` is explicit that what does not exist disappears rather
                    than greying out. */}
                    {/* `data-rmx-document` hands this one navigation back to the browser: the route
                    replies with the file, and the client runtime intercepts same-origin links
                    expecting a page it can render. */}
                    {filed ? (
                      <a
                        href={routes.invoices.document.href({ id: invoice.id })}
                        mix={secondaryButton}
                        data-rmx-document=""
                      >
                        Stáhnout PDF
                      </a>
                    ) : null}
                    {printsAsPrimary ? (
                      <PrintSheetButton isPrimary onArrival={printOnArrival} />
                    ) : null}
                    {primary === null || printsAsPrimary ? null : (
                      <PrimaryActionButton
                        action={primary}
                        remember={offersRemember(invoice.delivery, customerDelivery)}
                      />
                    )}
                  </div>
                </header>

                {awaitsHandover(invoice) ? (
                  <div mix={handoverStyle}>
                    <HandoverBand invoice={invoice} />
                  </div>
                ) : null}

                {/* The same split the sheet was rendered from, so the seam lands on the break
                rather than near it — see `invoice-sheet-pages.ts`. */}
                <SheetFrame
                  pages={paginateSheet(invoice, isDraftSheet(invoice)).length}
                  sheetHtml={sheetHtml}
                />
              </div>
            </OldLook>
          </div>
          <PageToasts isUnderDialog={dialog !== undefined} tallest={TALLEST_FAILURE_TOAST} />
        </main>
        {dialog}
      </Document>
    )
  }
}

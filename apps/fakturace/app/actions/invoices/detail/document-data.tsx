import type { Handle } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import {
  correctionDirection,
  dueDateOnDocument,
  hasDueDateOnDocument,
  paymentOnDocumentLabel,
  variableSymbol,
} from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { fieldColumnStyle, fieldsStyle, inlineLinkStyle, mutedStyle } from './styles.ts'

/**
 * What the doklad says about itself — the six fields the sheet carries, read without opening it.
 *
 * **The card exists for the one below it.** An opened older version lists these same six fields,
 * and a comparison that needs the PDF is not a comparison (`7l`). So the two are typeset alike
 * down to the label column, and the order is the doklad's own rather than this page's.
 *
 * **An empty value is a dash and the row stands.** The sheet does the opposite and drops the line
 * (`Doklad 12`); the difference is in what each is read as — a document there, a list of fields
 * here, and a list with holes in it cannot be compared against anything.
 *
 * The address, *Vystavil* and the account numbers are not here: the first is a delivery detail of
 * the sheet, the second is in the history and with a time, and the third is the same on every
 * invoice and therefore says nothing about this one.
 *
 * **A corrective document carries what its own sheet carries.** *K faktuře* comes first, where the
 * sheet prints it, and is the doklad's one way to the invoice — its history does not name it (`7l`,
 * 13 Sep 2026). A decrease has no term (`7j`), and no corrective document prints a note.
 *
 * **The fields, not the card around them.** The page keeps the cards, the parts keep their
 * contents.
 */
export function DocumentData(handle: Handle<{ customer: Customer | null; invoice: Invoice }>) {
  return () => {
    let { customer, invoice } = handle.props
    let symbol = variableSymbol(invoice)
    let direction = correctionDirection(invoice)

    return (
      <dl mix={fieldsStyle}>
        <div mix={fieldColumnStyle}>
          {invoice.corrects === null ? null : (
            <>
              <dt mix={mutedStyle}>K faktuře</dt>
              <dd class="num">
                <a
                  href={routes.invoices.detail.href({ id: invoice.corrects.id })}
                  mix={inlineLinkStyle}
                >
                  {invoice.corrects.number}
                </a>
              </dd>
            </>
          )}
          <dt mix={mutedStyle}>Odběratel</dt>
          <dd>
            {/* One field, one door: the name is the link, and a one-off party's name is plain
                text rather than a dimmed one — a dimmed link promises a page that will never
                exist. */}
            {customer === null ? (
              invoice.customer.name
            ) : (
              <a href={routes.customers.detail.href({ id: customer.id })} mix={inlineLinkStyle}>
                {invoice.customer.name}
              </a>
            )}
            {invoice.customer.identificationNumber === '' ? null : (
              <>
                {' · IČO '}
                <span class="num">{invoice.customer.identificationNumber}</span>
              </>
            )}
          </dd>
          <dt mix={mutedStyle}>Vystaveno</dt>
          <dd class="num">{formatDate(invoice.issueDate)}</dd>
          {/* The sheet's expression, like the header three lines above (`7c`): what stands next
              to the word *splatnost* is what the customer's own copy says. `.num` goes with the
              value rather than the row — `Při předání` is a word (Tokeny 04). */}
          {direction === 'decrease' ? null : (
            <>
              <dt mix={mutedStyle}>Splatnost</dt>
              <dd class={hasDueDateOnDocument(invoice) ? 'num' : undefined}>
                {dueDateOnDocument(invoice)}
              </dd>
            </>
          )}
        </div>
        <div mix={fieldColumnStyle}>
          <dt mix={mutedStyle}>Úhrada</dt>
          <dd>
            {paymentOnDocumentLabel(invoice.payment)}
            {symbol === null ? null : (
              <>
                {' · VS '}
                <span class="num">{symbol}</span>
              </>
            )}
          </dd>
          <dt mix={mutedStyle}>Objednávka</dt>
          <dd class="num">{invoice.orderNumber === '' ? '—' : invoice.orderNumber}</dd>
          {direction === null ? (
            <>
              <dt mix={mutedStyle}>Poznámka na faktuře</dt>
              <dd>{invoice.note === '' ? '—' : invoice.note}</dd>
            </>
          ) : null}
        </div>
      </dl>
    )
  }
}

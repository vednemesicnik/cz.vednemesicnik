import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { formatDate } from '../../../domain/dates.ts'
import type { DocumentVersion } from '../../../domain/document-version.ts'
import {
  dueDateOnDocument,
  hasDueDateOnDocument,
  paymentOnDocumentLabel,
  variableSymbol,
} from '../../../domain/invoice.ts'
import {
  formatAmount,
  formatAmountWithCurrency,
  formatQuantity,
} from '../../../domain/public/money.ts'
import {
  fieldColumnStyle,
  fieldsStyle,
  itemsTableStyle,
  lineTotalStyle,
  mutedStyle,
  numericStyle,
} from './styles.ts'

/* The version's data sit on a tint, so the card reads as one thing opening inside another.
   `--color-surface-sunken` is the role for exactly that — a plane sunk inside a card;
   `--color-surface` is the chrome's, and two per cent against white is not a second plane. */
const versionDataStyle = css({
  background: 'var(--color-surface-sunken)',
  borderRadius: 'var(--radius-md)',
  marginTop: '10px',
  padding: '18px 20px',
})

const versionDataLeadStyle = css({
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 14px',
})

/* One line, not the card's 18px heading: in the panel the total is a figure of the version,
   not the thing the screen is asking for. */
const versionTotalStyle = css({
  display: 'flex',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 600,
  gap: '26px',
  justifyContent: 'flex-end',
  lineHeight: 'var(--line-height-sm)',
  marginTop: '14px',
})

/**
 * The version's own data — what stood on the document when it was rendered.
 *
 * **Data, not a sheet.** No header, no QR, no layout of an invoice: anything resembling a
 * typeset document brings back the question *"can I print this?"*, and the answer is no. The
 * order is the doklad's own, because whoever compares reads twice in the same place.
 *
 * Every value comes from `snapshot`; nothing falls back to the live document. A field the
 * snapshot does not carry shows as `—`, since filling it from today's invoice would quietly
 * produce a version that never existed.
 */
export function VersionData(
  handle: Handle<{
    documentVersion: DocumentVersion
    sentOn: Temporal.PlainDateTime | null
    supersededBy: DocumentVersion
  }>,
) {
  return () => {
    let { documentVersion, sentOn, supersededBy } = handle.props
    let snapshot = documentVersion.snapshot
    let symbol = variableSymbol(snapshot)

    return (
      <div mix={versionDataStyle}>
        <p mix={versionDataLeadStyle}>
          <strong>Data verze {documentVersion.versionNumber}</strong> —{' '}
          {sentOn === null
            ? `vystavena ${formatDate(documentVersion.createdAt.toPlainDate())}`
            : `odeslána ${formatDate(sentOn.toPlainDate())}`}
          ,{' '}
          <span mix={mutedStyle}>
            nahrazena verzí {supersededBy.versionNumber} dne{' '}
            {formatDate(supersededBy.createdAt.toPlainDate())}.
          </span>
        </p>

        {/* Down one column and then the other: `7l` keeps the parties and the dates on the
            left and what the money did on the right, so two versions read in the same order. */}
        <dl mix={fieldsStyle}>
          <div mix={fieldColumnStyle}>
            <dt mix={mutedStyle}>Odběratel</dt>
            <dd>
              {snapshot.customer.name}
              {snapshot.customer.identificationNumber === '' ? null : (
                <>
                  {' · IČO '}
                  <span class="num">{snapshot.customer.identificationNumber}</span>
                </>
              )}
            </dd>
            <dt mix={mutedStyle}>Vystaveno</dt>
            <dd class="num">{formatDate(snapshot.issueDate)}</dd>
            {/* The expression the version's own sheet carried, not the date behind it (`7c`), so
                the line reads against the card above it rather than against a value the PDF of
                that version denies. */}
            <dt mix={mutedStyle}>Splatnost</dt>
            <dd class={hasDueDateOnDocument(snapshot) ? 'num' : undefined}>
              {dueDateOnDocument(snapshot)}
            </dd>
          </div>
          <div mix={fieldColumnStyle}>
            <dt mix={mutedStyle}>Úhrada</dt>
            <dd>
              {paymentOnDocumentLabel(snapshot.payment)}
              {symbol === null ? '' : ` · VS ${symbol}`}
            </dd>
            <dt mix={mutedStyle}>Objednávka</dt>
            <dd class="num">{snapshot.orderNumber === '' ? '—' : snapshot.orderNumber}</dd>
            {/* The note is a field of the version like any other, so an empty one says `—`
                rather than vanishing: a version that carried no note and a version whose note
                went missing must not look the same. */}
            <dt mix={mutedStyle}>Poznámka na faktuře</dt>
            <dd>{snapshot.note === '' ? '—' : snapshot.note}</dd>
          </div>
        </dl>

        <table mix={itemsTableStyle}>
          <thead>
            <tr>
              <th>Popis</th>
              <th mix={numericStyle}>Množství</th>
              <th mix={numericStyle}>Cena za MJ</th>
              <th mix={numericStyle}>Celkem</th>
            </tr>
          </thead>
          <tbody>
            {snapshot.items.map((item) => (
              <tr key={item.position}>
                <td>{item.description}</td>
                <td class="num" mix={numericStyle}>
                  {formatQuantity(item.quantity)} {item.unit}
                </td>
                <td class="num" mix={numericStyle}>
                  {formatAmount(item.unitPrice)}
                </td>
                <td class="num" mix={lineTotalStyle}>
                  {formatAmount(item.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div mix={versionTotalStyle}>
          <span>K úhradě</span>
          <span class="num">{formatAmountWithCurrency(snapshot.total)}</span>
        </div>
      </div>
    )
  }
}

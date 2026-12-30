import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import type { Customer, CustomerSummary } from '../../domain/customer.ts'
import { missingBillingDetails } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import {
  correctionAddendum,
  dueDateOnDocument,
  hasDueDateOnDocument,
  invoiceState,
} from '../../domain/invoice.ts'
import { settledOn, settledTotal } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { invoiceActions } from '../../ui/invoice-actions.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { focusRing } from '../../ui/public/focus.ts'
import { days, invoices as invoiceCount } from '../../ui/public/plurals.ts'
import { rules, soonestIssue } from '../../ui/recurrence-labels.ts'
import { RowActions } from '../../ui/row-actions.tsx'
import { StatusChip } from '../../ui/status-chip.tsx'
import { alertBandStyle, bandActionStyle, quietBandStyle } from './bands.ts'
import { CustomerBanners } from './customer-banners.tsx'
import { CustomerLayout } from './customer-layout.tsx'

/**
 * One customer.
 *
 * The design calls this "a card of debt, not a card of contact", and the order
 * follows from that: first what is wrong, then the details somebody checks before
 * invoicing, then the history.
 *
 * The details are **read rows, not a form**. Editing is a separate page, so nobody
 * changes an IČO while hunting for an e-mail address. The invoice history carries
 * a "Zaplaceno" column and the average days to pay, which is the only thing that
 * reveals a customer who reliably pays only after a reminder.
 */

const columnsStyle = css({
  display: 'grid',
  gap: '30px 48px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  marginBottom: '30px',

  '@media (max-width: 900px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const sectionTitleStyle = css({
  color: 'var(--color-accent)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-2xs)',
  margin: '0 0 12px',
})

const rowsStyle = css({
  alignItems: 'baseline',
  display: 'grid',
  fontSize: 'var(--font-size-sm)',
  gap: '9px 20px',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  lineHeight: 'var(--line-height-sm)',
})

const mutedStyle = css({ color: 'var(--color-ink-soft)' })

/* A value that is not there, said in words — `1b` (40 Odběratel), as the Údaje tab does. */
const blankStyle = css({ color: 'var(--color-ink-soft)', fontStyle: 'italic' })

const subLineStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const historyHeadStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  marginBottom: '8px',
})

const historyNoteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const tableScrollStyle = css({ overflowX: 'auto', overflowY: 'visible' })

const tableStyle = css({
  borderCollapse: 'collapse',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  width: '100%',

  /* What a cell's own block takes over, though this selector weighs more. */
  '@layer defaults': {
    '& th': { textAlign: 'start' },
  },

  '& th': {
    borderBottom: '1px solid var(--color-line-control)',
    color: 'var(--color-ink-faint)',
    fontSize: 'var(--font-size-xs)',
    fontWeight: 500,
    lineHeight: 'var(--line-height-xs)',
    padding: '10px',
  },

  '& td': {
    borderBottom: '1px solid var(--color-divider)',
    padding: '11px 10px',
    verticalAlign: 'middle',
  },

  '& tbody tr:hover': {
    background: 'var(--color-row-hover)',
  },
})

const numericStyle = css({ textAlign: 'end' })

/* `1b` (40 Odběratel) draws it in the place the table would stand, below a divider and
   left-aligned with the columns above rather than centred in a box: it is the start of a
   history, not a notice about one. */
const emptyStyle = css({
  alignItems: 'flex-start',
  borderTop: '1px solid var(--color-divider)',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  maxWidth: '620px',
  paddingTop: '34px',
})

const emptyTitleStyle = css({
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-md)',
  margin: 0,
})

const emptyBodyStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: 0,
})

const emptyActionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' })

/* A link inside a sentence, `Základ a vstupy → Odkaz a akční slovo`: the underline in the sentence's
   own ink is its one mark, since the accent at rest means a word that stands alone. Hover may
   take the accent. No padding, so the sentence's leading does not move. */
const noteLinkStyle = css({
  borderRadius: 'var(--radius-sm)',
  color: 'inherit',
  textDecoration: 'underline',

  '&:hover': { color: 'var(--color-accent-800)' },

  ...focusRing,
})

const CZECH_LIST = new Intl.ListFormat('cs', { type: 'conjunction' })

const emptyNoteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '14px 0 0',
})

export type CustomerDetailPageProps = {
  /** Mean days from issue to payment, or null when nothing has been paid yet. */
  averageDaysToPay: number | null
  customer: Customer
  /** The standing orders this customer holds — the tab counts them and the band reads them. */
  plans: RecurrencePlan[]
  editor?: LayoutEditor
  invoices: Invoice[]
  orgName: string
  summary: CustomerSummary
  today: Temporal.PlainDate
}

export function CustomerDetailPage(handle: Handle<CustomerDetailPageProps>) {
  return () => {
    let { averageDaysToPay, customer, editor, invoices, orgName, plans, summary, today } =
      handle.props

    // What arrived, not what was invoiced: a part-paid invoice contributes its part.
    let paidTotal = invoices
      .filter((invoice) => invoice.status !== 'cancelled')
      .reduce((total, invoice) => total + settledTotal(invoice.payments), 0)

    return (
      <CustomerLayout
        current="overview"
        customer={customer}
        editor={editor}
        orgName={orgName}
        recurrenceCount={plans.length}
        title={customer.name}
      >
        {/* Blocking state first, then money, then the plan — the stack order is fixed. */}
        <CustomerBanners customer={customer} plans={plans} />

        {summary.overdueDays > 0 ? (
          <div mix={alertBandStyle} role="alert">
            <span>
              <strong>
                {formatAmountWithCurrency(summary.outstanding)} po splatnosti{' '}
                {days(summary.overdueDays)}.
              </strong>{' '}
              {summary.reminders === 0
                ? 'Zatím bez upomínky.'
                : `Odesláno upomínek: ${summary.reminders}.`}
            </span>
          </div>
        ) : null}

        {/*
          A customer with history and no rule still gets the band, or the first rule could
          only be found in a tab nobody opens until something is in it. One with no invoice
          and no rule does not, `1b` (40 Odběratel): the empty history below makes the same
          offer, larger and explained.
        */}
        {invoices.length === 0 && plans.length === 0 ? null : (
          <div mix={quietBandStyle}>
            <span>{describeRecurrence(plans, today)}</span>
            <a
              href={routes.customers.recurrence.href({ id: customer.id })}
              mix={[secondaryButton, bandActionStyle]}
            >
              {plans.length === 0 ? 'Nastavit opakování' : 'Spravovat opakování'}
            </a>
          </div>
        )}

        <div mix={columnsStyle}>
          <div>
            <h2 mix={sectionTitleStyle}>Fakturační údaje</h2>
            <div mix={rowsStyle}>
              <Row label="Název">{customer.name}</Row>
              <Row label="IČO">
                {customer.identificationNumber === '' ? (
                  <span mix={mutedStyle}>—</span>
                ) : (
                  <span class="num">{customer.identificationNumber}</span>
                )}
              </Row>
              {/*
                No DIČ here. `Odběratel` 1a draws this block as a summary — name, IČO, address — and
                leaves the full reading to Údaje: a sole trader and a non-payer both have
                none, so the row would more often print an absence than a number.
              */}
              <Row label="Zřizovatel">
                {customer.founder === '' ? <span mix={mutedStyle}>—</span> : customer.founder}
              </Row>
              <Row label="Adresa">
                {customer.street === '' && customer.city === '' ? (
                  <span mix={mutedStyle}>—</span>
                ) : (
                  [customer.street, [customer.zip, customer.city].join(' ').trim()]
                    .filter((part) => part !== '')
                    .join(', ')
                )}
              </Row>
            </div>
          </div>

          <div>
            <h2 mix={sectionTitleStyle}>Kontakt a výchozí hodnoty</h2>
            <div mix={rowsStyle}>
              <Row label="E‑mail">
                {customer.email === '' ? <span mix={blankStyle}>nezadán</span> : customer.email}
                {customer.ccEmail === '' ? null : (
                  <div mix={subLineStyle}>kopie: {customer.ccEmail}</div>
                )}
              </Row>
              <Row label="Telefon">
                {customer.phone === '' ? (
                  <span mix={mutedStyle}>—</span>
                ) : (
                  <span class="num">{customer.phone}</span>
                )}
              </Row>
              <Row label="Splatnost">
                {customer.dueDays === null ? (
                  <span mix={mutedStyle}>podle Nastavení</span>
                ) : (
                  <span class="num">{days(customer.dueDays)}</span>
                )}
              </Row>
              <Row label="Poznámka">
                {customer.note === '' ? <span mix={mutedStyle}>—</span> : customer.note}
              </Row>
            </div>
          </div>
        </div>

        {invoices.length === 0 ? (
          <EmptyHistory customer={customer} hasPlans={plans.length > 0} />
        ) : (
          <>
            <div mix={historyHeadStyle}>
              <h2 mix={sectionTitleStyle} style={{ margin: 0 }}>
                Faktury tomuto odběrateli
              </h2>
              <span mix={historyNoteStyle}>
                {invoiceCount(invoices.length)} · zaplaceno {formatAmountWithCurrency(paidTotal)}
                {averageDaysToPay === null
                  ? ''
                  : ` · průměrně zaplaceno za ${days(averageDaysToPay)}`}
              </span>
            </div>

            <div mix={tableScrollStyle}>
              <table mix={tableStyle}>
                <thead>
                  <tr>
                    <th>Číslo</th>
                    <th mix={numericStyle}>Částka</th>
                    <th>Vystaveno</th>
                    <th>Splatnost</th>
                    <th>Zaplaceno</th>
                    <th>Stav</th>
                    <th mix={numericStyle}>Akce</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td class="num">
                        <a href={routes.invoices.detail.href({ id: invoice.id })}>
                          {invoice.number ?? 'bez čísla'}
                        </a>
                      </td>
                      <td class="num" mix={numericStyle}>
                        {formatAmountWithCurrency(invoice.total)}
                      </td>
                      <td class="num">
                        {invoiceState(invoice, today) === 'draft'
                          ? '—'
                          : formatDate(invoice.issueDate)}
                      </td>
                      {/* The sheet's expression, like the detail's header (`7c`). `.num` goes
                          with the value rather than the column: `Při předání` is a word, so
                          it takes neither the tabular figures nor the nowrap (Tokeny 04). */}
                      <td class={hasDueDateOnDocument(invoice) ? 'num' : undefined}>
                        {dueDateOnDocument(invoice)}
                      </td>
                      <td class="num">
                        {settledOn(invoice.total, invoice.payments) === null ? (
                          <span mix={mutedStyle}>—</span>
                        ) : (
                          formatDate(settledOn(invoice.total, invoice.payments)!)
                        )}
                      </td>
                      <td>
                        {/* The history holds every document of this customer, the corrective ones
                            included, so the addendum is read off the same list. */}
                        <StatusChip
                          addendum={correctionAddendum(invoice, invoices)}
                          invoice={invoice}
                          today={today}
                        />
                      </td>
                      <td>
                        <RowActions actions={invoiceActions(invoice, today, 'list')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CustomerLayout>
    )
  }
}

/**
 * A customer nobody has invoiced yet: what the history will hold, and the first step.
 *
 * `1b` (40 Odběratel) and `1t` draw it with the step the customer allows. A record that can
 * be invoiced offers the first invoice; one missing part of its address offers to fill it in,
 * because a button that cannot succeed is not shown (`1t`). An archived customer is offered
 * nothing — its band has already said that no invoice can be made.
 *
 * The recurrence half goes when a rule already exists: the band above names it then, and
 * inviting somebody to set up what they have set up would be the offer the band exists to
 * replace.
 */
function EmptyHistory(handle: Handle<{ customer: Customer; hasPlans: boolean }>) {
  return () => {
    let { customer, hasPlans } = handle.props
    let title = <h2 mix={emptyTitleStyle}>Tomuto odběrateli jste ještě nic nefakturovali</h2>

    if (customer.archived) {
      return <div mix={emptyStyle}>{title}</div>
    }

    let missing = missingBillingDetails(customer)
    let canInvoice = missing.length === 0
    let editHref = routes.customers.edit.href({ id: customer.id })

    return (
      <div mix={emptyStyle}>
        {title}
        <p mix={emptyBodyStyle}>
          {canInvoice ? (
            <>
              Až vystavíte první fakturu, uvidíte tady historii, stav plateb a částky po splatnosti.
              {hasPlans ? null : (
                <>
                  {' '}
                  Pokud jde o pravidelnou platbu, můžete opakování nastavit hned — první faktura pak
                  vznikne v den, který určíte jako <em>první vystavení</em>.
                </>
              )}
            </>
          ) : (
            /* What is missing is only ever the address: the customer form requires the name. */
            <>
              Až doplníte {CZECH_LIST.format(missing)}, půjde vystavit první fakturu a uvidíte tady
              historii, stav plateb a částky po splatnosti.
              {hasPlans
                ? null
                : ' Opakování se dá nastavit už teď — pravidlo si počká a vystaví, jakmile bude adresa celá.'}
            </>
          )}
        </p>
        <div mix={emptyActionsStyle}>
          {canInvoice ? (
            <a
              href={`${routes.invoices.new.href()}?customer=${encodeURIComponent(customer.id)}`}
              mix={primaryButton}
            >
              Vystavit první fakturu
            </a>
          ) : (
            <a href={editHref} mix={primaryButton}>
              Doplnit údaje
            </a>
          )}
          {hasPlans ? null : (
            <a href={routes.customers.recurrence.href({ id: customer.id })} mix={secondaryButton}>
              Nastavit opakování
            </a>
          )}
        </div>
        {/* Once, and as what it is — `1b` (40 Odběratel): a missing address stops delivery,
            not issuing. */}
        {customer.email.trim() === '' ? (
          <p mix={emptyNoteStyle}>
            Chybí {canInvoice ? '' : 'i '}e‑mail pro doručení faktur —{' '}
            <a href={editHref} mix={noteLinkStyle}>
              doplnit v Údajích
            </a>
            . Vystavení nebrání; bez e‑mailu se faktura dá jen stáhnout jako PDF.
          </p>
        ) : null}
      </div>
    )
  }
}

/**
 * The band's one sentence: whether anything repeats, and when it next fires.
 *
 * A literal date, never "přibližně" — the scheduler runs inside this application, so it
 * knows exactly, and hedging would only make somebody go and check.
 */
function describeRecurrence(plans: RecurrencePlan[], today: Temporal.PlainDate): RemixNode {
  if (plans.length === 0) {
    return (
      <span>
        <strong>Opakované faktury: žádné.</strong> Pokud jde o pravidelnou platbu, může ji
        vystavovat pravidlo samo.
      </span>
    )
  }

  let soonest = soonestIssue(plans, today)

  return (
    <span>
      <strong>Opakované faktury: {rules(plans.length)}.</strong>{' '}
      {soonest === null
        ? 'Žádné z nich teď nevystavuje.'
        : `Příští vystavení ${formatDate(soonest)}.`}
    </span>
  )
}

function Row(handle: Handle<{ children?: RemixNode; label: string }>) {
  return () => (
    <>
      <span mix={mutedStyle}>{handle.props.label}</span>
      <span>{handle.props.children}</span>
    </>
  )
}

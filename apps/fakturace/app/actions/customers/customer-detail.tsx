import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import type { Customer, OverdueDebt } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { days } from '../../ui/public/plurals.ts'
import { rules, soonestIssue } from '../../ui/recurrence-labels.ts'
import { CustomerBanners } from './customer-banners.tsx'
import { CustomerInvoices } from './customer-invoices.tsx'
import { CustomerLayout } from './customer-layout.tsx'
import { reminderHref } from './customer-links.ts'
import { remindedText } from './overdue-text.ts'
import { customerSectionsStyle } from './customer-sections-style.ts'
import { NoInvoices } from './no-invoices.tsx'
import { NoValue } from './no-value.tsx'

/* The lines of an address or of a note, as they were written. */
const linesStyle = css({ overflowWrap: 'anywhere', whiteSpace: 'pre-line' })

export type CustomerDetailPageProps = {
  /** Mean days from issue to payment, or null when nothing has been paid yet. */
  averageDaysToPay: number | null
  customer: Customer
  editor: LayoutEditor
  /** The newest first. */
  invoices: readonly Invoice[]
  overdue: OverdueDebt | null
  plans: readonly RecurrencePlan[]
  today: Temporal.PlainDate
}

/**
 * _Přehled_ (`Odběratel 1a`): what is wrong, what is checked before an invoice, then the invoices. Every
 * other fact about the customer stands on _Údaje_.
 */
export function CustomerDetailPage(handle: Handle<CustomerDetailPageProps>) {
  return () => {
    let { averageDaysToPay, customer, editor, invoices, overdue, plans, today } = handle.props

    return (
      <CustomerLayout
        current="overview"
        customer={customer}
        editor={editor}
        recurrenceCount={plans.length}
        title={customer.name}
      >
        <CustomerBanners customer={customer} plans={plans} />
        {overdue === null ? null : <OverdueBanner overdue={overdue} today={today} />}
        {/* Without an invoice and a plan, the empty history offers the same step. */}
        {customer.archived || (invoices.length === 0 && plans.length === 0) ? null : (
          <RecurrenceBanner customerId={customer.id} plans={plans} today={today} />
        )}
        <CustomerFacts customer={customer} />
        {invoices.length === 0 ? (
          <NoInvoices customer={customer} hasPlans={plans.length > 0} />
        ) : (
          <CustomerInvoices averageDaysToPay={averageDaysToPay} invoices={invoices} today={today} />
        )}
      </CustomerLayout>
    )
  }
}

/** What is past its day, never the whole debt, with the reminder one step away. */
function OverdueBanner(handle: Handle<{ overdue: OverdueDebt; today: Temporal.PlainDate }>) {
  return () => {
    let { overdue, today } = handle.props
    let { amount, days: lateDays, invoiceCount, toRemind } = overdue
    let isOne = invoiceCount === 1

    return (
      <Callout tone="error">
        <CalloutTitle>
          {isOne
            ? tied`${formatAmountWithCurrency(amount)} po splatnosti ${days(lateDays)}`
            : tied`${formatAmountWithCurrency(amount)} po splatnosti, nejdéle ${days(lateDays)}`}
        </CalloutTitle>
        {toRemind === null ? null : (
          <>
            {remindedText(overdue, today)}
            <CalloutActions>
              <ButtonLink href={reminderHref(toRemind.id)} size="sm" variant="outline">
                Poslat upomínku
              </ButtonLink>
            </CalloutActions>
          </>
        )}
      </Callout>
    )
  }
}

/** Whether something repeats and when it is next issued, with the way to set it up. */
function RecurrenceBanner(
  handle: Handle<{
    customerId: string
    plans: readonly RecurrencePlan[]
    today: Temporal.PlainDate
  }>,
) {
  return () => {
    let { customerId, plans, today } = handle.props
    let hasPlans = plans.length > 0
    let soonest = soonestIssue(plans, today)

    return (
      <Callout tone="info">
        <CalloutTitle>
          {hasPlans ? tied`Opakované faktury: ${rules(plans.length)}` : 'Opakované faktury: žádné'}
        </CalloutTitle>
        {!hasPlans
          ? tied`Podle pravidla se faktury vystavují automaticky.`
          : soonest === null
            ? tied`Další vystavení není naplánované.`
            : tied`Příští vystavení ${formatDate(soonest)}.`}
        <CalloutActions>
          <ButtonLink
            href={routes.customers.recurrence.index.href({ id: customerId })}
            size="sm"
            variant="outline"
          >
            {hasPlans ? 'Spravovat opakování' : 'Nastavit opakování'}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}

function CustomerFacts(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props
    let address = [customer.street, `${customer.zip} ${customer.city}`.trim()]
      .filter((line) => line !== '')
      .join('\n')

    return (
      <div mix={customerSectionsStyle}>
        <DetailSection>
          <DetailSectionTitle>Fakturační údaje</DetailSectionTitle>
          <DetailRows>
            <DetailRow>
              <DetailRowLabel>Název</DetailRowLabel>
              <DetailRowValue mix={linesStyle}>{customer.name}</DetailRowValue>
            </DetailRow>
            <DetailRow>
              <DetailRowLabel>IČO</DetailRowLabel>
              <DetailRowValue>
                {customer.identificationNumber === '' ? (
                  <NoValue>nevyplněno</NoValue>
                ) : (
                  <TabularFigure>{customer.identificationNumber}</TabularFigure>
                )}
              </DetailRowValue>
            </DetailRow>
            <DetailRow>
              <DetailRowLabel>Adresa</DetailRowLabel>
              <DetailRowValue mix={linesStyle}>
                {address === '' ? <NoValue>nevyplněna</NoValue> : address}
              </DetailRowValue>
            </DetailRow>
          </DetailRows>
        </DetailSection>
        <DetailSection>
          <DetailSectionTitle>Kontakt a výchozí hodnoty</DetailSectionTitle>
          <DetailRows>
            <DetailRow>
              <DetailRowLabel>E-mail</DetailRowLabel>
              <DetailRowValue>
                {customer.email === '' ? (
                  <NoValue>nevyplněn</NoValue>
                ) : (
                  <EmailAddress email={customer.email} />
                )}
              </DetailRowValue>
            </DetailRow>
            <DetailRow>
              <DetailRowLabel>Splatnost</DetailRowLabel>
              <DetailRowValue>
                {customer.dueDays === null ? (
                  <NoValue>podle Nastavení</NoValue>
                ) : (
                  tied`${days(customer.dueDays)}`
                )}
              </DetailRowValue>
            </DetailRow>
            <DetailRow>
              <DetailRowLabel>Poznámka</DetailRowLabel>
              <DetailRowValue mix={linesStyle}>
                {customer.note === '' ? <NoValue>žádná</NoValue> : customer.note}
              </DetailRowValue>
            </DetailRow>
          </DetailRows>
        </DetailSection>
      </div>
    )
  }
}

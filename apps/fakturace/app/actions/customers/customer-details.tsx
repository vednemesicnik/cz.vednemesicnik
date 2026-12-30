import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle, type RemixNode } from 'remix/component'

import {
  type Customer,
  type CustomerAudit,
  deliveryLabel,
  paymentLabel,
} from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import { roundingLabel } from '../../domain/public/money.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { authorName } from '../../ui/author-name.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { days } from '../../ui/public/plurals.ts'
import { firingPlans } from '../../ui/recurrence-labels.ts'
import { CustomerBanners } from './customer-banners.tsx'
import { CustomerLayout } from './customer-layout.tsx'
import { type CustomerQuestion, CustomerQuestionDialog } from './customer-question-dialog.tsx'
import { customerSectionsStyle } from './customer-sections-style.ts'
import { NoValue } from './no-value.tsx'

/* The lines of an address or of a note, as they were written. */
const linesStyle = css({ overflowWrap: 'anywhere', whiteSpace: 'pre-line' })

const footStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
})

const footNoteStyle = css({
  color: 'var(--text-secondary)',
  flex: '1 1 240px',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
  minWidth: 0,
})

export type CustomerDetailsPageProps = {
  customer: Customer
  editor: LayoutEditor
  personNames: PersonNames
  plans: readonly RecurrencePlan[]
  today: Temporal.PlainDate
  /** The act asked about, in a dialog over the page. */
  question?: CustomerQuestion
}

/**
 * _Údaje_ (`1l`, `1u`): everything the record holds, to be read. What archives or deletes the
 * customer stands apart in the foot. _Smazat_ is there even for a customer with invoices, since
 * its dialog says what holds them and offers the archive.
 */
export function CustomerDetailsPage(handle: Handle<CustomerDetailsPageProps>) {
  return () => {
    let { customer, editor, personNames, plans, question, today } = handle.props
    let isIssuing = firingPlans(plans, today).length > 0
    let { id } = customer
    let address = [customer.street, `${customer.zip} ${customer.city}`.trim()]
      .filter((line) => line !== '')
      .join('\n')
    let contact = [customer.contactName, customer.phone].filter((part) => part !== '').join(', ')

    return (
      <CustomerLayout
        current="details"
        customer={customer}
        dialog={
          question === undefined ? undefined : (
            <CustomerQuestionDialog customer={customer} question={question} />
          )
        }
        editor={editor}
        recurrenceCount={plans.length}
        title={tied`Údaje: ${customer.name}`}
      >
        <CustomerBanners customer={customer} plans={plans} today={today} />
        <div mix={customerSectionsStyle}>
          <DetailSection>
            <DetailSectionTitle>Identifikace</DetailSectionTitle>
            <DetailRows>
              <Fact label="Název">{customer.name}</Fact>
              <Fact label="IČO">
                <Figures text={customer.identificationNumber} />
              </Fact>
              <Fact label="DIČ">
                <Figures text={customer.taxNumber} />
              </Fact>
              <Fact label="Adresa">{address === '' ? <NoValue>nevyplněna</NoValue> : address}</Fact>
              {customer.founder === '' ? null : <Fact label="Zřizovatel">{customer.founder}</Fact>}
            </DetailRows>
          </DetailSection>
          <DetailSection>
            <DetailSectionTitle>Doručování faktur</DetailSectionTitle>
            <DetailRows>
              <Fact label="E-mail">
                {customer.email === '' ? (
                  <NoValue>nevyplněn</NoValue>
                ) : (
                  <EmailAddress email={customer.email} />
                )}
              </Fact>
              <Fact label="Kopie">
                {customer.ccEmail === '' ? (
                  <NoValue>neposílá se</NoValue>
                ) : (
                  <EmailAddress email={customer.ccEmail} />
                )}
              </Fact>
              <Fact label="Způsob doručení">{deliveryLabel(customer.delivery)}</Fact>
              <Fact label="Kontaktní osoba">
                {contact === '' ? <NoValue>nevyplněna</NoValue> : contact}
              </Fact>
            </DetailRows>
          </DetailSection>
          <DetailSection>
            <DetailSectionTitle>Výchozí hodnoty faktur</DetailSectionTitle>
            <DetailRows>
              <Fact label="Splatnost">
                {customer.dueDays === null ? (
                  <NoValue>podle Nastavení</NoValue>
                ) : (
                  tied`${days(customer.dueDays)}`
                )}
              </Fact>
              <Fact label="Způsob platby">{paymentLabel(customer.payment)}</Fact>
              <Fact label="Zaokrouhlení">{roundingLabel(customer.rounding)}</Fact>
            </DetailRows>
          </DetailSection>
          <DetailSection>
            <DetailSectionTitle>Interní údaje</DetailSectionTitle>
            <DetailRows>
              <Fact label="Poznámka">
                {customer.note === '' ? <NoValue>žádná</NoValue> : customer.note}
              </Fact>
              <Fact label="Založeno">
                <Stamp audit={customer.created} personNames={personNames} />
              </Fact>
              <Fact label="Změněno">
                <Stamp audit={customer.updated} personNames={personNames} />
              </Fact>
            </DetailRows>
          </DetailSection>
        </div>
        <div mix={footStyle}>
          {/* Coming back out of the archive is in the head of the page. */}
          {customer.archived ? null : (
            <>
              <ButtonLink href={routes.customers.askArchive.href({ id })} variant="outline">
                Archivovat odběratele…
              </ButtonLink>
              <p mix={footNoteStyle}>
                {isIssuing
                  ? tied`Dokud je odběratel v archivu, nemůžete ho vybrat na nové faktuře. Faktury i pravidla opakování zůstanou v aplikaci. Zapnutá pravidla se pozastaví.`
                  : tied`Dokud je odběratel v archivu, nemůžete ho vybrat na nové faktuře. Jeho faktury zůstanou v aplikaci.`}
              </p>
            </>
          )}
          <ButtonLink href={routes.customers.askDelete.href({ id })} tone="danger" variant="ghost">
            Smazat odběratele…
          </ButtonLink>
        </div>
      </CustomerLayout>
    )
  }
}

function Fact(handle: Handle<{ children?: RemixNode; label: string }>) {
  return () => (
    <DetailRow>
      <DetailRowLabel>{handle.props.label}</DetailRowLabel>
      <DetailRowValue mix={linesStyle}>{handle.props.children}</DetailRowValue>
    </DetailRow>
  )
}

function Figures(handle: Handle<{ text: string }>) {
  return () => {
    let { text } = handle.props
    return text === '' ? <NoValue>nevyplněno</NoValue> : <TabularFigure>{text}</TabularFigure>
  }
}

/** The day and the person, for a record kept since the app has written them down. */
function Stamp(handle: Handle<{ audit: CustomerAudit | null; personNames: PersonNames }>) {
  return () => {
    let { audit, personNames } = handle.props
    if (audit === null) return <NoValue>nezaznamenáno</NoValue>
    return (
      <span>
        <TabularFigure>{formatDate(audit.on)}</TabularFigure>
        {', '}
        <PersonName {...authorName(audit.by, personNames)} />
      </span>
    )
  }
}

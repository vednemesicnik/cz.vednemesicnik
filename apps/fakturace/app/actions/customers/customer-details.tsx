import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import type { Customer } from '../../domain/customer.ts'
import { deliveryLabel, isDeletable, paymentLabel } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import { roundingLabel } from '../../domain/public/money.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { authorName } from '../../ui/author-name.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import {
  archiveOffer,
  asClause,
  deletionReason,
  invoiceCounts,
  planCounts,
} from '../../ui/customer-deletion.ts'
import type { Question } from '../../ui/public/question.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { ghostButton, secondaryButton } from '../../ui/public/button.ts'
import { days } from '../../ui/public/plurals.ts'
import { firingPlans } from '../../ui/recurrence-labels.ts'
import { CustomerBanners } from './customer-banners.tsx'
import { CustomerLayout } from './customer-layout.tsx'

/**
 * Everything the app knows about a customer, as reading rather than as a form — `1l`.
 *
 * *"Údaje se čtou častěji než mění."* So not a form with the inputs greyed out, but four
 * groups arranged by the question each answers: who this is, where the invoice goes, what
 * a new invoice starts from, and what we write to ourselves about them. Editing is a thing
 * you go and do, which is why it is a button and its own address.
 *
 * The dangerous actions sit in the footer, apart from everything else and described by what
 * they will do rather than by their names. *Smazat* is offered there even though a customer
 * with invoices can never be deleted — the refusal is the useful screen, because it counts
 * what holds the record and points at archiving instead.
 *
 * That footer belongs to an *active* customer. An archived one has *Vrátit z archivu* in the
 * head (`customer-layout.tsx`), so the footer keeps only *Smazat*: the same POST offered
 * twice on one screen has nothing to say about which of the two to press.
 */

const groupsStyle = css({
  display: 'grid',
  gap: '30px 56px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  maxWidth: '940px',

  '@media (max-width: 820px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const headingStyle = css({
  color: 'var(--color-accent)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-2xs)',
  margin: '0 0 10px',
})

const rowsStyle = css({
  alignItems: 'baseline',
  columnGap: '20px',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gridTemplateColumns: 'minmax(0, auto) minmax(0, 1fr)',
  lineHeight: 'var(--line-height-xs)',
  rowGap: '8px',
})

const termStyle = css({ color: 'var(--color-ink-soft)' })

/** What an unanswered field looks like: a dash, never a blank that reads as a bug. */
const blankStyle = css({ color: 'var(--color-ink-soft)', fontStyle: 'italic' })

/*
 * Pushed to the bottom edge rather than trailing the content by a fixed gap — the design
 * stretches the reading to fill the page and leaves the two dangerous actions alone down
 * there. `auto` collapses to nothing once the content is tall enough to fill on its own,
 * which is the behaviour wanted: the separation is the rule and the space, in that order.
 */
const footerStyle = css({
  alignItems: 'center',
  borderTop: '1px solid var(--color-divider)',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  marginTop: 'auto',
  paddingTop: '16px',
})

const mutedStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/* The figure set apart from what it means, which is how the design draws every count in
   this dialog: the number is the thing being counted, the sentence is why it matters. */
const tallyStyle = css({
  alignItems: 'baseline',
  background: 'var(--color-neutral-100)',
  borderRadius: 'var(--radius-md)',
  columnGap: '12px',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  lineHeight: 'var(--line-height-xs)',
  padding: '10px 13px',
  rowGap: '5px',
})

const allowedTallyStyle = css({
  background: 'var(--color-danger-fill)',
  color: 'var(--color-danger-ink)',
})

const offerHeadingStyle = css({ color: 'var(--color-text)', fontWeight: 600, margin: '4px 0 0' })

export type CustomerDetailsPageProps = {
  customer: Customer
  editor?: LayoutEditor
  orgName: string
  personNames: PersonNames
  /** The standing orders, which the tab counts and the banners read. */
  plans: RecurrencePlan[]
}

export function CustomerDetailsPage(handle: Handle<CustomerDetailsPageProps>) {
  return () => {
    let { customer, editor, orgName, personNames, plans } = handle.props

    return (
      <CustomerLayout
        current="details"
        customer={customer}
        editor={editor}
        orgName={orgName}
        recurrenceCount={plans.length}
        title={`Údaje — ${customer.name}`}
      >
        <CustomerBanners customer={customer} plans={plans} />

        <div mix={groupsStyle}>
          <Group heading="Identifikace">
            <Row term="Název">{customer.name}</Row>
            <Row term="IČO">
              {customer.identificationNumber === '' ? (
                <Blank>nevyplněno</Blank>
              ) : (
                <span class="num">{customer.identificationNumber}</span>
              )}
            </Row>
            <Row term="DIČ">
              {/*
                The same word as IČO one row above, because the blank means the same thing:
                nobody filled it in. Whether the party pays VAT is not on the record — only
                `taxNumber` is — and ARES returns no DIČ for a non-payer, so a blank arrives
                on a payer's record too (`1l`).
              */}
              {customer.taxNumber === '' ? (
                <Blank>nevyplněno</Blank>
              ) : (
                <span class="num">{customer.taxNumber}</span>
              )}
            </Row>
            <Row term="Adresa">
              <Address customer={customer} />
            </Row>
            {customer.founder === '' ? null : <Row term="Zřizovatel">{customer.founder}</Row>}
          </Group>

          <Group heading="Doručování faktur">
            <Row term="E‑mail">
              {customer.email === '' ? <Blank>nevyplněno</Blank> : customer.email}
            </Row>
            <Row term="Kopie">
              {customer.ccEmail === '' ? <Blank>nikam</Blank> : customer.ccEmail}
            </Row>
            <Row term="Způsob">{deliveryLabel(customer.delivery)}</Row>
            <Row term="Kontaktní osoba">
              <Contact customer={customer} />
            </Row>
          </Group>

          <Group heading="Výchozí hodnoty faktur">
            <Row term="Splatnost">
              {customer.dueDays === null ? (
                <Blank>podle Nastavení</Blank>
              ) : (
                <span class="num">{days(customer.dueDays)}</span>
              )}
            </Row>
            <Row term="Způsob platby">{paymentLabel(customer.payment)}</Row>
            <Row term="Zaokrouhlení">{roundingLabel(customer.rounding)}</Row>
          </Group>

          <Group heading="Interní">
            <Row term="Poznámka">{customer.note === '' ? <Blank>žádná</Blank> : customer.note}</Row>
            <Row term="Založeno">
              <Stamp audit={customer.created} personNames={personNames} />
            </Row>
            <Row term="Změněno">
              <Stamp audit={customer.updated} personNames={personNames} />
            </Row>
          </Group>
        </div>

        <div mix={footerStyle}>
          {/*
            One direction only, so no longer a toggle. Coming back out of the archive is
            the head's button now — the same POST offered twice on one screen has nothing
            to say about which of the two to press. What the footer used to explain about
            returning is in the archive band, where it is read on all three tabs instead
            of on this one after a scroll.
          */}
          {customer.archived ? null : (
            <>
              <form action={routes.customers.archive.href({ id: customer.id })} method="post">
                <CsrfField />
                <button mix={secondaryButton} type="submit">
                  Archivovat odběratele
                </button>
                <input name="archived" type="hidden" value="true" />
              </form>
              <span mix={mutedStyle}>
                zmizí z výběru na nové faktuře, historie i pravidla zůstanou
              </span>
            </>
          )}
          {/*
            Offered even when it will be refused. The refusal is the useful screen — it
            counts what holds the record and points at archiving, which is what the person
            wanted — so hiding the way to it would leave them looking for one.
          */}
          <a
            data-ask
            href={routes.customers.askDelete.href({ id: customer.id })}
            mix={ghostButton}
            /* Pushed away from the archive button, but only while there is one to push away
               from — alone in the bar it would float to the far end for no reason. */
            style={{
              color: 'var(--color-danger-ink)',
              marginLeft: customer.archived ? undefined : 'auto',
            }}
          >
            Smazat
          </a>
        </div>
      </CustomerLayout>
    )
  }
}

/**
 * The answer to pressing *Smazat* — four of them, and which one shows is the record's own
 * business rather than a preference.
 *
 * *"Zákaz s cestou dál."* Three of the four refuse, and a refusal here is not an error the
 * user made: nothing is red, nothing is lost, and each says what holds the record in
 * numbers before offering the thing they actually wanted — archiving, in full colour,
 * because it is the only press the refusal leaves.
 *
 * Only the fourth deletes, and it offers nothing instead: archiving stands in the footer of
 * the page underneath, said and explained, so pressing *Smazat* was already a decision
 * against it. *"Archiv nabízí dialog jen tam, kde mazání nejde."*
 *
 * Words and no surface, because the same question is asked on two: as a card over this card,
 * and as the act's own page where no script runs — `10a` (90 Adresy a routování). The screen
 * refusal comes back to is the caller's, since only the caller knows which surface this is.
 */
export function deleteQuestion(input: {
  customer: Customer
  invoiceCount: number
  outstanding: number
  overdueCount: number
  plans: RecurrencePlan[]
  today: Temporal.PlainDate
}): Question {
  let { customer, invoiceCount, outstanding, overdueCount, plans, today } = input
  let running = firingPlans(plans, today)

  if (isDeletable(invoiceCount, plans.length)) {
    return {
      children: (
        <>
          <p>
            Nemá jedinou fakturu ani pravidlo, takže po něm nezůstane nic — adresa, IČO i e‑mail
            zmizí ze systému.{' '}
            <strong style={{ color: 'var(--color-danger-ink)' }}>Vrátit to nejde</strong>; zadat ho
            znovu půjde jako nového odběratele.
          </p>
          {/* The permission counted the same way the refusal counts its reasons. */}
          <div mix={[tallyStyle, allowedTallyStyle]}>
            <span class="num">0</span>
            <span>faktur — v účetnictví po něm není žádný doklad</span>
            <span class="num">0</span>
            <span>pravidel — nic mu nemá co vystavit</span>
          </div>
        </>
      ),
      closeLabel: 'Zrušit',
      confirmLabel: 'Smazat odběratele',
      danger: true,
      post: routes.customers.delete.href({ id: customer.id }),
      title: `Smazat odběratele ${customer.name}?`,
    }
  }

  let invoiceLine = invoiceCounts(invoiceCount, outstanding, overdueCount)
  let planLine = planCounts(plans, today)
  /*
   * One rule and no invoice: there is a second road out, and unlike the invoice cases it
   * really does end in the deletion that was asked for. It is offered as a sentence and
   * not a button — a button beside *Archivovat odběratele* would read as its equal, when
   * one is a single press that finishes the job and the other leaves the decision, goes
   * somewhere else and comes back six steps later.
   */
  let onlyPlan = invoiceCount === 0 && plans.length === 1 ? plans[0] : undefined

  return {
    children: (
      <>
        <p>{deletionReason(invoiceCount, plans.length)}</p>

        <div mix={tallyStyle}>
          {invoiceLine === null ? null : (
            <>
              <span class="num">{invoiceLine.figure}</span>
              <span>{invoiceLine.detail}</span>
            </>
          )}
          {planLine === null ? null : (
            <>
              <span class="num">{planLine.figure}</span>
              <span>{planLine.detail}</span>
            </>
          )}
        </div>

        {customer.archived ? (
          <p>
            V archivu už je, takže ve výběru na nové faktuře nefiguruje — víc s ním udělat nejde.
          </p>
        ) : onlyPlan === undefined ? (
          <>
            <p mix={offerHeadingStyle}>Chcete ho místo toho archivovat?</p>
            <p>{archiveOffer(running.length)}</p>
          </>
        ) : (
          <>
            <p mix={offerHeadingStyle}>Zbývají dvě cesty</p>
            <p>
              <strong>Archivovat:</strong> {asClause(archiveOffer(running.length))}
              <br />
              <strong>Smazat pravidlo:</strong> pak už odběratele nedrží nic a smazat půjde.
            </p>
          </>
        )}
      </>
    ),
    closeLabel: 'Zrušit',
    confirmLabel: customer.archived ? undefined : 'Archivovat odběratele',
    fields: customer.archived ? undefined : <input name="archived" type="hidden" value="true" />,
    post: customer.archived ? undefined : routes.customers.archive.href({ id: customer.id }),
    title: 'Tohoto odběratele smazat nelze',
  }
}

function Group(handle: Handle<{ children?: RemixNode; heading: string }>) {
  return () => (
    <div>
      <h2 mix={headingStyle}>{handle.props.heading}</h2>
      <div mix={rowsStyle}>{handle.props.children}</div>
    </div>
  )
}

function Row(handle: Handle<{ children?: RemixNode; term: string }>) {
  return () => (
    <>
      <span mix={termStyle}>{handle.props.term}</span>
      <span>{handle.props.children}</span>
    </>
  )
}

function Blank(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={blankStyle}>{handle.props.children}</span>
}

/**
 * The address as it would be written on an envelope, ending at the town.
 *
 * No country line: the app invoices in the Czech Republic only, and a *Česká republika*
 * under every Brno address is a line nobody reads and everybody has to skip (`1l`, `1u`).
 */
function Address(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props
    let town = [customer.zip, customer.city].filter((part) => part !== '').join(' ')

    if (customer.street === '' && town === '') return <Blank>nevyplněna</Blank>

    return (
      <>
        {customer.street === '' ? null : (
          <>
            {customer.street}
            <br />
          </>
        )}
        {town}
      </>
    )
  }
}

/** "Klára Vzorová, 000 000 002" — whichever halves there are. */
function Contact(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props
    let parts = [customer.contactName, customer.phone].filter((part) => part !== '')

    return parts.length === 0 ? <Blank>nikdo konkrétní</Blank> : <>{parts.join(', ')}</>
  }
}

/** "4. 9. 2024 · Marek Vzorový", or nothing dressed up as something. */
function Stamp(handle: Handle<{ audit: Customer['created']; personNames: PersonNames }>) {
  return () => {
    let { audit, personNames } = handle.props
    if (audit === null) return <Blank>nezaznamenáno</Blank>

    return (
      <>
        <span class="num">{formatDate(audit.on)}</span>
        <span mix={termStyle}>
          {' · '}
          <PersonName {...authorName(audit.by, personNames)} />
        </span>
      </>
    )
  }
}

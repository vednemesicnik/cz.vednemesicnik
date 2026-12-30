import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { nextIssueOn, type RecurrencePlan } from '../../../domain/recurrence.ts'
import type { LeftDraft } from '../../../domain/scheduled-act.ts'
import { routes } from '../../../routes.ts'
import { CustomerBanners, missingDetailsText } from '../customer-banners.tsx'
import {
  addressText,
  draftReason,
  exhaustedText,
  leftDraftText,
  waitingAdvice,
} from './rule-banner-words.ts'
import { isIssuedBySchedule, type RuleState, type RuleWaiting } from './rule-state.ts'

export type RuleBannersProps = {
  customer: Customer
  isAdministrator: boolean
  plan: RecurrencePlan
  /** Who signs for the association today, by the name a refused signer is kept under. */
  signerName: string | null
  state: RuleState
  today: Temporal.PlainDate
  waiting: RuleWaiting
}

/**
 * What stands over a standing order: why it cannot be worked with, then what it left for a person,
 * in one band however much that is (`1j`, `1v`, `1k`). That band speaks of a missing address too;
 * before the order left anything, the address is the customer's own band.
 */
export function RuleBanners(handle: Handle<RuleBannersProps>) {
  return () => {
    let { customer, isAdministrator, plan, signerName, state, today, waiting } = handle.props
    let { drafts, unsent } = waiting
    let next = state === 'running' ? nextIssueOn(plan, today) : null
    let [draft] = drafts
    let [invoice] = unsent
    let waitingCount = drafts.length + unsent.length
    let isLive = state === 'running' || state === 'paused'
    /* An order that issues nothing now needs the address only for the drafts it left. */
    let missing =
      draft === undefined && (customer.archived || !isLive) ? null : missingDetailsText(customer)

    return (
      <>
        {customer.archived ? (
          <Callout tone="info">
            <CalloutTitle>{tied`Odběratel je v archivu`}</CalloutTitle>
            {tied`Pravidlo si teď můžete jen prohlédnout. Upravit a zapnout ho můžete, až odběratele vrátíte z archivu.`}
          </Callout>
        ) : state === 'exhausted' ? (
          <ExhaustedBanner plan={plan} />
        ) : null}
        {customer.archived || !isLive || waitingCount > 0 ? null : (
          <CustomerBanners customer={customer} plans={[plan]} today={today} />
        )}
        {waitingCount > 1 ? (
          <WaitingBanner missing={missing} next={next} plan={plan} waiting={waiting} />
        ) : draft !== undefined && draft.isWanted ? (
          <WantedDraftBanner invoice={draft.invoice} missing={missing} plan={plan} />
        ) : draft !== undefined ? (
          <LeftDraftBanner
            customer={customer}
            draft={draft}
            isAdministrator={isAdministrator}
            next={plan.outcome === 'issued' ? next : null}
            signerName={signerName}
          />
        ) : invoice !== undefined ? (
          <UnsentBanner invoice={invoice} missing={missing} plan={plan} />
        ) : null}
      </>
    )
  }
}

function ExhaustedBanner(handle: Handle<{ plan: RecurrencePlan }>) {
  return () => {
    let { plan } = handle.props
    return (
      <Callout tone="info">
        <CalloutTitle>Vyčerpáno</CalloutTitle>
        {exhaustedText(plan)}
        <CalloutActions>
          <ButtonLink
            href={routes.customers.recurrence.edit.href({ id: plan.customerId, planId: plan.id })}
            size="sm"
            variant="outline"
          >
            Upravit pravidlo
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}

type LeftDraftBannerProps = Pick<
  RuleBannersProps,
  'customer' | 'isAdministrator' | 'signerName'
> & {
  draft: LeftDraft
  next: Temporal.PlainDate | null
}

function LeftDraftBanner(handle: Handle<LeftDraftBannerProps>) {
  return () => {
    let { customer, draft, isAdministrator, next, signerName } = handle.props
    let { isAddressToFill, isSignerToChange, sentences } = leftDraftText({
      draft,
      isAdministrator,
      isSignerAppointed: draft.signer !== null && draft.signer.name === signerName,
      missing: missingDetailsText(customer),
      next,
    })

    return (
      <Callout tone="warning">
        <CalloutTitle>
          {tied`Místo faktury z ${formatDate(draft.invoice.issueDate)} zůstal koncept`}
        </CalloutTitle>
        {sentences.join(' ')}
        <CalloutActions>
          {isAddressToFill ? <FillAddressLink customerId={customer.id} /> : null}
          <OpenLink invoice={draft.invoice} />
          {isSignerToChange ? (
            <ButtonLink
              data-rmx-document
              href={routes.settings.signatures.askSignatory.href()}
              size="sm"
              variant="outline"
            >
              Vybrat podepisujícího
            </ButtonLink>
          ) : null}
        </CalloutActions>
      </Callout>
    )
  }
}

type LoneBannerProps = {
  invoice: Invoice
  /** The parts of the address the customer lacks, or null when nothing needs them. */
  missing: string | null
  plan: RecurrencePlan
}

/** A rule that was to leave a draft: nothing went wrong, it only waits. It may issue invoices since. */
function WantedDraftBanner(handle: Handle<LoneBannerProps>) {
  return () => {
    let { invoice, missing, plan } = handle.props
    return (
      <Callout tone={missing === null ? 'info' : 'warning'}>
        <CalloutTitle>
          {tied`Koncept z ${formatDate(invoice.issueDate)} čeká na kontrolu`}
        </CalloutTitle>
        {plan.outcome === 'draft' ? tied`Podle pravidla se připravují jen koncepty. ` : null}
        {tied`Koncept zkontrolujte, fakturu vystavte a odešlete.`}
        {missing === null ? null : ` ${addressText(missing, null)}`}
        <CalloutActions>
          {missing === null ? null : <FillAddressLink customerId={plan.customerId} />}
          <OpenLink invoice={invoice} />
        </CalloutActions>
      </Callout>
    )
  }
}

function UnsentBanner(handle: Handle<LoneBannerProps>) {
  return () => {
    let { invoice, missing, plan } = handle.props
    return (
      <Callout tone={missing === null ? 'info' : 'warning'}>
        <CalloutTitle>{tied`Faktura ${invoice.number ?? ''} čeká na odeslání`}</CalloutTitle>
        {isIssuedBySchedule(invoice)
          ? tied`Faktura se automaticky vystavila ${formatDate(invoice.issueDate)}. `
          : null}
        {tied`Odběratel ji dostane, až mu ji odešlete.`}
        {missing === null ? null : ` ${addressText(missing, null)}`}
        <CalloutActions>
          {missing === null ? null : <FillAddressLink customerId={plan.customerId} />}
          <OpenLink invoice={invoice} />
        </CalloutActions>
      </Callout>
    )
  }
}

function FillAddressLink(handle: Handle<{ customerId: Customer['id'] }>) {
  return () => (
    <ButtonLink
      href={routes.customers.edit.href({ id: handle.props.customerId })}
      size="sm"
      variant="outline"
    >
      Doplnit údaje odběratele
    </ButtonLink>
  )
}

function OpenLink(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { id, status } = handle.props.invoice
    return (
      <ButtonLink href={routes.invoices.detail.href({ id })} size="sm" variant="outline">
        {status === 'draft' ? 'Otevřít koncept' : 'Otevřít fakturu'}
      </ButtonLink>
    )
  }
}

type WaitingBannerProps = {
  /** The parts of the address the customer lacks, or null when nothing needs them. */
  missing: string | null
  next: Temporal.PlainDate | null
  plan: RecurrencePlan
  waiting: RuleWaiting
}

/** Several things at once: each may wait for a reason of its own, and each opens by itself. */
function WaitingBanner(handle: Handle<WaitingBannerProps>) {
  return () => {
    let {
      missing,
      next,
      plan,
      waiting: { drafts, unsent },
    } = handle.props
    let isProblem = missing !== null || drafts.some((draft) => !draft.isWanted)

    return (
      <Callout tone={isProblem ? 'warning' : 'info'}>
        <CalloutTitle>{tied`K vyřízení · ${drafts.length + unsent.length}`}</CalloutTitle>
        <CalloutList>
          {drafts.map((draft) => (
            <li key={draft.invoice.id}>
              <a href={routes.invoices.detail.href({ id: draft.invoice.id })}>
                {tied`Koncept z ${formatDate(draft.invoice.issueDate)}`}
              </a>
              {`: ${draftReason(draft)}`}
            </li>
          ))}
          {unsent.map((invoice) => (
            <li key={invoice.id}>
              <a href={routes.invoices.detail.href({ id: invoice.id })}>
                {`Faktura ${invoice.number ?? ''}`}
              </a>
              {tied`: čeká na odeslání`}
            </li>
          ))}
        </CalloutList>
        {waitingAdvice({ drafts, missing, next, plan, unsent })}
        {missing === null ? null : (
          <CalloutActions>
            <FillAddressLink customerId={plan.customerId} />
          </CalloutActions>
        )}
      </Callout>
    )
  }
}

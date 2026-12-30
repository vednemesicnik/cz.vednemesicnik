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
import { draftReason, exhaustedText, leftDraftText, waitingAdvice } from './rule-banner-words.ts'
import type { RuleState, RuleWaiting } from './rule-state.ts'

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
 * in one band however much that is (`1j`, `1v`, `1k`). An address missing before it left anything
 * is the customer's own band.
 */
export function RuleBanners(handle: Handle<RuleBannersProps>) {
  return () => {
    let { customer, isAdministrator, plan, signerName, state, today, waiting } = handle.props
    let { drafts, unsent } = waiting
    let next = state === 'running' ? nextIssueOn(plan, today) : null
    let [draft] = drafts
    let [invoice] = unsent
    let isAlone = drafts.length + unsent.length === 1
    let isLive = state === 'running' || state === 'paused'
    /* The band of one draft left for the address speaks of the address itself. */
    let isAddressSaid = isAlone && draft !== undefined && !draft.isWanted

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
        {customer.archived || !isLive || isAddressSaid ? null : (
          <CustomerBanners customer={customer} plans={[plan]} today={today} />
        )}
        {!isAlone && drafts.length + unsent.length > 0 ? (
          <WaitingBanner next={next} plan={plan} waiting={waiting} />
        ) : draft !== undefined && draft.isWanted ? (
          <WantedDraftBanner invoice={draft.invoice} />
        ) : draft !== undefined ? (
          <LeftDraftBanner
            customer={customer}
            draft={draft}
            isAdministrator={isAdministrator}
            next={plan.outcome === 'issued' ? next : null}
            signerName={signerName}
          />
        ) : invoice !== undefined ? (
          <UnsentBanner invoice={invoice} />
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
          {isAddressToFill ? (
            <ButtonLink
              href={routes.customers.edit.href({ id: customer.id })}
              size="sm"
              variant="outline"
            >
              Doplnit údaje odběratele
            </ButtonLink>
          ) : null}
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

/** A rule that was to leave a draft: nothing went wrong, it only waits. */
function WantedDraftBanner(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { invoice } = handle.props
    return (
      <Callout tone="info">
        <CalloutTitle>
          {tied`Koncept z ${formatDate(invoice.issueDate)} čeká na kontrolu`}
        </CalloutTitle>
        {tied`Podle pravidla se připravují jen koncepty. Koncept zkontrolujte, fakturu vystavte a odešlete.`}
        <CalloutActions>
          <OpenLink invoice={invoice} />
        </CalloutActions>
      </Callout>
    )
  }
}

function UnsentBanner(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { invoice } = handle.props
    return (
      <Callout tone="info">
        <CalloutTitle>{tied`Faktura ${invoice.number ?? ''} čeká na odeslání`}</CalloutTitle>
        {tied`Faktura se automaticky vystavila ${formatDate(invoice.issueDate)}. Odběratel ji dostane, až mu ji odešlete.`}
        <CalloutActions>
          <OpenLink invoice={invoice} />
        </CalloutActions>
      </Callout>
    )
  }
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
  next: Temporal.PlainDate | null
  plan: RecurrencePlan
  waiting: RuleWaiting
}

/** Several things at once: each may wait for a reason of its own, and each opens by itself. */
function WaitingBanner(handle: Handle<WaitingBannerProps>) {
  return () => {
    let {
      next,
      plan,
      waiting: { drafts, unsent },
    } = handle.props
    let isProblem = drafts.some((draft) => !draft.isWanted)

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
        {waitingAdvice({ drafts, next, plan, unsent })}
      </Callout>
    )
  }
}

import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ActionMenuGroup } from '@vednemesicnik/ui/public/action-menu-group/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { DetailHeaderActions } from '@vednemesicnik/ui/public/detail-header-actions/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { Customer } from '../../../domain/customer.ts'
import { dayOf, formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import { authorName } from '../../../ui/author-name.ts'
import { lastDocument, STATE_TAGS } from './rule-row-words.ts'
import type { RuleState } from './rule-state.ts'

export type RuleHeaderProps = {
  customer: Customer
  invoices: readonly Invoice[]
  personNames: PersonNames
  plan: RecurrencePlan
  state: RuleState
}

/** The name of the rule, why it issues nothing where it does not, and what can be done with it. */
export function RuleHeader(handle: Handle<RuleHeaderProps>) {
  return () => {
    let { customer, invoices, personNames, plan, state } = handle.props
    return (
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>{plan.name}</PageTitle>
          {state === 'running' ? null : (
            <StatusTag
              detail={stateDetail(plan, invoices, personNames)}
              tone={STATE_TAGS[state].tone}
            >
              {STATE_TAGS[state].label}
            </StatusTag>
          )}
        </DetailHeaderAbout>
        <RuleActions customer={customer} plan={plan} state={state} />
      </DetailHeader>
    )
  }
}

/** Who stopped the rule and when, or its last invoice when it ran out by itself (`1k`). */
function stateDetail(
  plan: RecurrencePlan,
  invoices: readonly Invoice[],
  personNames: PersonNames,
): string | undefined {
  let stopped = plan.ended ?? plan.paused
  if (stopped !== null) {
    let { email, name } = authorName(stopped.by, personNames)
    let who = [name, email].filter((part) => part !== null).join(', ')
    return tied`${formatDate(dayOf(stopped.at))} · ${who}`
  }

  let last = lastDocument(plan, invoices)
  return last === null
    ? undefined
    : tied`${last.label.toLocaleLowerCase('cs')} ${formatDate(last.day)}`
}

type RuleActionsProps = Pick<RuleHeaderProps, 'customer' | 'plan' | 'state'>

/** An act that would not go through is left out; the band under the header says why. */
function RuleActions(handle: Handle<RuleActionsProps>) {
  return () => {
    let { customer, plan, state } = handle.props
    let address = { id: customer.id, planId: plan.id }
    let menuLabel = tied`Další možnosti pravidla ${plan.name}`
    let deletion: ActionMenuItem = {
      href: routes.customers.recurrence.askDelete.href(address),
      isSameTab: true,
      label: 'Smazat pravidlo…',
      tone: 'danger',
    }
    let hasIssued = plan.issued > 0

    if (state === 'ended') return null
    if (customer.archived) {
      return hasIssued ? null : (
        <DetailHeaderActions>
          <ActionMenu items={[deletion]} label={menuLabel} size="md" />
        </DetailHeaderActions>
      )
    }

    let items: ActionMenuItem[] = [
      hasIssued
        ? {
            href: routes.customers.recurrence.askEnd.href(address),
            isSameTab: true,
            label: 'Ukončit pravidlo…',
            tone: 'danger',
          }
        : deletion,
    ]
    if (state === 'running') {
      items.unshift(
        {
          action: routes.customers.recurrence.pause.href(address),
          csrfToken: getCsrfToken(getContext()),
          label: 'Pozastavit',
        },
        { isSeparator: true },
      )
    }

    return (
      <DetailHeaderActions>
        {state === 'paused' ? (
          <form action={routes.customers.recurrence.resume.href(address)} method="post">
            <CsrfField />
            <PendingSubmit label="Zapnout" pendingLabel="Zapíná se…" size="md" />
          </form>
        ) : null}
        <ActionMenuGroup>
          <ButtonLink href={routes.customers.recurrence.edit.href(address)} variant="outline">
            Upravit
          </ButtonLink>
          <ActionMenu items={items} label={menuLabel} opensFrom="group" size="md" />
        </ActionMenuGroup>
      </DetailHeaderActions>
    )
  }
}

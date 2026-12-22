import type { Handle } from 'remix/component'

import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { QueueItemActions } from '@vednemesicnik/ui/public/queue-item-actions/component.tsx'
import { QueueItemHead } from '@vednemesicnik/ui/public/queue-item-head/component.tsx'
import { QueueItem } from '@vednemesicnik/ui/public/queue-item/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { UNDO_LABEL } from '../../domain/review.ts'
import { STATE_LABELS } from '../../domain/roster-list.ts'
import {
  ASSIGN_LABEL,
  CHOOSE_RETURN_LABEL,
  CONFIRM_LABEL,
  DISMISS_LABEL,
  DISMISSED_LABEL,
  RETURN_LABEL,
  UNDO_RETURN_DISMISSAL_LABEL,
} from '../../domain/suggestion-list.ts'
import { stepsOf, type Suggestion, type SuggestionStep } from '../../domain/suggestions.ts'
import { routes } from '../../routes.ts'
import { QueueCardSubmit } from '../../ui/public/queue-card-submit/component.tsx'
import { type ListView, withView } from './list-address.ts'
import { SuggestionFacts } from './suggestion-facts.tsx'
import {
  SUGGESTION_EMAIL_FIELD,
  SUGGESTION_KIND_FIELD,
  SUGGESTION_PERSON_FIELD,
} from './suggestion-fields.ts'
import { undoAddress } from './undo-address.ts'

/*
 * On both forms: one key, so the button pressed becomes the other step, and the page change leaves
 * its focus and the queue's scroll where they are.
 */
const DISMISSAL_FORM = {
  'data-rmx-key': 'dismissal',
  'data-rmx-reset-focus': 'false',
  'data-rmx-reset-scroll': 'false',
} as const

type StepProps = {
  aboutId: string
  /** Whether it is the card's main action, the first one. */
  isMain: boolean
  step: SuggestionStep
  suggestion: Suggestion
  view: ListView
}

/** A step that opens a dialog, or the return of the only person it can be, at once (`16t`). */
function Step(handle: Handle<StepProps>) {
  return () => {
    let { aboutId, isMain, step, suggestion, view } = handle.props
    let { email, formerHolders, id } = suggestion
    let variant = isMain ? ('solid' as const) : ('outline' as const)
    if (step === 'return' && formerHolders.length === 1) {
      return (
        <form
          action={withView(routes.newsroom.returnPerson.href({ id }), view)}
          data-rmx-key="return"
          method="post"
        >
          <CsrfField />
          <QueueCardSubmit aboutId={aboutId} variant={variant}>
            {RETURN_LABEL}
          </QueueCardSubmit>
          <input name={SUGGESTION_EMAIL_FIELD} type="hidden" value={email} />
          <input name={SUGGESTION_PERSON_FIELD} type="hidden" value={formerHolders[0]!.id} />
        </form>
      )
    }
    let [route, label] = {
      assign: [routes.newsroom.askAssign, ASSIGN_LABEL] as const,
      confirm: [routes.newsroom.askConfirm, CONFIRM_LABEL] as const,
      return: [routes.newsroom.askReturn, CHOOSE_RETURN_LABEL] as const,
    }[step]
    return (
      <ButtonLink
        aria-describedby={aboutId}
        href={withView(route.href({ id }), view)}
        size="sm"
        variant={variant}
      >
        {label}
      </ButtonLink>
    )
  }
}

export type SuggestionCardProps = {
  /** When it was dismissed, on the card that stays until the next load; `null` while it waits. */
  settledAt: Temporal.Instant | null
  suggestion: Suggestion
  view: ListView
}

/**
 * One address and what came from it (`16l`, `16m`), under the name of whoever on the roster returns
 * (`16t`, `16u`). The main action is the first one, for whom the contributions most likely name.
 */
export function SuggestionCard(handle: Handle<SuggestionCardProps>) {
  return () => {
    let { settledAt, suggestion, view } = handle.props
    let { email, formerHolders, id, kinds, name, returning } = suggestion
    let aboutId = `suggestion-${id}-about`
    let dismissHref = withView(routes.newsroom.dismiss.href({ id }), view)
    let tag =
      settledAt === null ? (returning === null ? null : STATE_LABELS.former) : DISMISSED_LABEL

    return (
      <QueueItem id={`suggestion-${id}`} isSettled={settledAt !== null}>
        <QueueItemHead aboutId={aboutId} meta={<EmailAddress email={email} />} title={name}>
          {tag === null ? null : (
            <StatusTag isOnTint={settledAt !== null} tone="neutral">
              {tag}
            </StatusTag>
          )}
        </QueueItemHead>
        <SuggestionFacts suggestion={suggestion} />
        <QueueItemActions>
          {settledAt === null ? (
            <>
              {stepsOf(suggestion).map((step, index) => (
                <Step
                  aboutId={aboutId}
                  isMain={index === 0}
                  step={step}
                  suggestion={suggestion}
                  view={view}
                />
              ))}
              <form action={dismissHref} method="post" {...DISMISSAL_FORM}>
                <CsrfField />
                <QueueCardSubmit aboutId={aboutId} variant="ghost">
                  {DISMISS_LABEL}
                </QueueCardSubmit>
                <input name={SUGGESTION_EMAIL_FIELD} type="hidden" value={email} />
                {kinds.map((kind) => (
                  <input name={SUGGESTION_KIND_FIELD} type="hidden" value={kind} />
                ))}
              </form>
            </>
          ) : (
            <form action={undoAddress(dismissHref, settledAt)} method="post" {...DISMISSAL_FORM}>
              <CsrfField />
              <QueueCardSubmit aboutId={aboutId} variant="ghost">
                {formerHolders.length === 0 ? UNDO_LABEL : UNDO_RETURN_DISMISSAL_LABEL}
              </QueueCardSubmit>
            </form>
          )}
        </QueueItemActions>
      </QueueItem>
    )
  }
}

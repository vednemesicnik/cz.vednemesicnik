import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailList } from '@vednemesicnik/ui/public/detail-list/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { QueueItemActions } from '@vednemesicnik/ui/public/queue-item-actions/component.tsx'
import { QueueItemHead } from '@vednemesicnik/ui/public/queue-item-head/component.tsx'
import { QueueItem } from '@vednemesicnik/ui/public/queue-item/component.tsx'
import { Queue } from '@vednemesicnik/ui/public/queue/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { UNDO_LABEL } from '../../domain/review.ts'
import type { RosterPerson } from '../../domain/roster.ts'
import {
  ASSIGN_LABEL,
  CONFIRM_LABEL,
  contributionLine,
  contributionsLabel,
  DISMISS_LABEL,
  DISMISSED_LABEL,
  moreContributionsLabel,
  namesakeLine,
  NAMESAKES_LABEL,
  NO_EMAILS,
  OTHER_NAMES_LABEL,
  rolesLine,
  signaturesLine,
  SUGGESTIONS_LABEL,
  SUGGESTIONS_LEAD,
} from '../../domain/suggestion-list.ts'
import type { Contribution, Suggestion, SuggestionsView } from '../../domain/suggestions.ts'
import { routes } from '../../routes.ts'
import { QueueCardSubmit } from '../../ui/public/queue-card-submit/component.tsx'
import { detailHref } from '../issues/detail-href.ts'
import { type ListView, withView } from './list-address.ts'
import { undoAddress } from './undo-address.ts'

/** The fields a dismissal is posted with: what the editor saw, and so decided about. */
export const SUGGESTION_EMAIL_FIELD = 'email'
export const SUGGESTION_KIND_FIELD = 'kind'

/** Up to this many contributions stand whole; of more, the last `SHOWN_OF_MANY` (`16m`). */
const MANY = 5
const SHOWN_OF_MANY = 3

/* The canvas' `.intro`: over the cards alone, under the page's own lead. */
const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
  maxWidth: 'var(--detail-main-width)',
  textWrap: 'pretty',
})

const factsStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  listStyle: 'none',
  margin: 0,
  padding: 0,

  '& > li': {
    alignItems: 'flex-start',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    minWidth: 0,
    overflowWrap: 'anywhere',
  },
  'details > &': { marginTop: '4px' },
})

const factStyle = css({ color: 'var(--text-secondary)' })

const moreStyle = css({ marginTop: '8px' })

/*
 * On both forms: one key, so the button pressed becomes the other step, and the page change leaves
 * its focus and the queue's scroll where they are.
 */
const DISMISSAL_FORM = {
  'data-rmx-key': 'dismissal',
  'data-rmx-reset-focus': 'false',
  'data-rmx-reset-scroll': 'false',
} as const

const summaryStyle = css({
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  fontWeight: 'var(--font-weight-medium)',
  paddingBlock: '6px',
  width: 'fit-content',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '@media (max-width: 767.98px)': { paddingBlock: '12px' },
})

/** Where the contribution stands in its issue: the article's row, or the group's. */
function contributionHref(contribution: Contribution): string {
  let issue = { name: contribution.issueName }
  if (contribution.articleId !== null) return detailHref(issue, 'all', contribution.articleId)
  let group = contribution.kind === 'artworks' ? contribution.groupId : null
  return `${detailHref(issue, 'all')}${group === null ? '' : `#group-${group}`}`
}

function Contributions(handle: Handle<{ contributions: readonly Contribution[] }>) {
  return () => (
    <ul mix={factsStyle}>
      {handle.props.contributions.map((contribution) => (
        <li>
          <Link href={contributionHref(contribution)}>{contribution.title}</Link>
          <span mix={factStyle}>{contributionLine(contribution)}</span>
          {contribution.kind === 'artworks' ? (
            <span mix={factStyle}>{signaturesLine(contribution.signatures)}</span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

function Namesakes(handle: Handle<{ people: readonly RosterPerson[] }>) {
  return () => (
    <ul mix={factsStyle}>
      {handle.props.people.map((person) => (
        <li>
          <span>{namesakeLine(person)}</span>
          <span mix={factStyle}>
            {rolesLine(person.roles)} ·{' '}
            {person.emails.length === 0
              ? NO_EMAILS
              : person.emails.map((email, index) => (
                  <>
                    {index === 0 ? null : ', '}
                    <EmailAddress email={email} />
                  </>
                ))}
          </span>
        </li>
      ))}
    </ul>
  )
}

type SuggestionCardProps = {
  /** When it was dismissed, on the card that stays until the next load; `null` while it waits. */
  settledAt: Temporal.Instant | null
  suggestion: Suggestion
  view: ListView
}

/**
 * One address and what came from it (`16l`, `16m`). With somebody of the same name on the roster it
 * is likely theirs, so the main action, the first one, is then to add the address to them.
 */
function SuggestionCard(handle: Handle<SuggestionCardProps>) {
  return () => {
    let { settledAt, suggestion, view } = handle.props
    let { contributions, email, id, kinds, name, namesakes, otherNames } = suggestion
    let aboutId = `suggestion-${id}-about`
    let shown = contributions.length < MANY ? contributions : contributions.slice(0, SHOWN_OF_MANY)
    let rest = contributions.slice(shown.length)
    let hasNamesakes = namesakes.length > 0
    let confirm = (
      <ButtonLink
        aria-describedby={aboutId}
        href={withView(routes.newsroom.askConfirm.href({ id }), view)}
        size="sm"
        variant={hasNamesakes ? 'outline' : 'solid'}
      >
        {CONFIRM_LABEL}
      </ButtonLink>
    )
    let assign = (
      <ButtonLink
        aria-describedby={aboutId}
        href={withView(routes.newsroom.askAssign.href({ id }), view)}
        size="sm"
        variant={hasNamesakes ? 'solid' : 'outline'}
      >
        {ASSIGN_LABEL}
      </ButtonLink>
    )
    let dismissHref = withView(routes.newsroom.dismiss.href({ id }), view)

    return (
      <QueueItem id={`suggestion-${id}`} isSettled={settledAt !== null}>
        <QueueItemHead aboutId={aboutId} meta={<EmailAddress email={email} />} title={name}>
          {settledAt === null ? null : (
            <StatusTag isOnTint tone="neutral">
              {DISMISSED_LABEL}
            </StatusTag>
          )}
        </QueueItemHead>
        <DetailList>
          <dt>{contributionsLabel(contributions.length)}</dt>
          <dd>
            <Contributions contributions={shown} />
            {rest.length === 0 ? null : (
              <details mix={moreStyle}>
                <summary mix={summaryStyle}>{moreContributionsLabel(rest.length)}</summary>
                <Contributions contributions={rest} />
              </details>
            )}
          </dd>
          {otherNames.length === 0 ? null : (
            <>
              <dt>{OTHER_NAMES_LABEL}</dt>
              <dd>{otherNames.join(', ')}</dd>
            </>
          )}
          {hasNamesakes ? (
            <>
              <dt>{NAMESAKES_LABEL}</dt>
              <dd>
                <Namesakes people={namesakes} />
              </dd>
            </>
          ) : null}
        </DetailList>
        <QueueItemActions>
          {settledAt === null ? (
            <>
              {hasNamesakes ? assign : confirm}
              {hasNamesakes ? confirm : assign}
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
                {UNDO_LABEL}
              </QueueCardSubmit>
            </form>
          )}
        </QueueItemActions>
      </QueueItem>
    )
  }
}

/** The proposals for the roster, one card for each address (`16l`, `16o`). */
export function SuggestionQueue(
  handle: Handle<{
    settledAt: Temporal.Instant | null
    shown: SuggestionsView['shown']
    view: ListView
  }>,
) {
  return () => {
    let { settledAt, shown, view } = handle.props
    return (
      <>
        <p mix={leadStyle}>{SUGGESTIONS_LEAD}</p>
        <Queue aria-label={SUGGESTIONS_LABEL}>
          {shown.map(({ isSettled, suggestion }) => (
            <SuggestionCard
              key={suggestion.id}
              settledAt={isSettled ? settledAt : null}
              suggestion={suggestion}
              view={view}
            />
          ))}
        </Queue>
      </>
    )
  }
}

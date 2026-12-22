import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { DetailList } from '@vednemesicnik/ui/public/detail-list/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { SINCE_LABELS } from '../../domain/roster-list.ts'
import type { RosterPerson } from '../../domain/roster.ts'
import {
  contributionLine,
  contributionsLabel,
  FORMER_HOLDERS_LABEL,
  formerHolderLine,
  leftOnText,
  moreContributionsLabel,
  namesakeLine,
  NAMESAKES_LABEL,
  NO_EMAILS,
  OTHER_NAMES_LABEL,
  otherEmailsLabel,
  rolesLine,
  sentNamesLabel,
  signaturesLine,
} from '../../domain/suggestion-list.ts'
import type { Contribution, Suggestion } from '../../domain/suggestions.ts'
import { detailHref } from '../issues/detail-href.ts'
import { EmailList } from './email-list.tsx'

/** Up to this many contributions stand whole; of more, the last `SHOWN_OF_MANY` (`16m`). */
const MANY = 5
const SHOWN_OF_MANY = 3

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
            {person.emails.length === 0 ? NO_EMAILS : <EmailList emails={person.emails} />}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The only person with the address, as the roster has them (`16b`). */
function Holder(handle: Handle<{ email: string; person: RosterPerson }>) {
  return () => {
    let { email, person } = handle.props
    let otherEmails = person.emails.filter((other) => other !== email)
    return (
      <>
        <dt>{SINCE_LABELS.former}</dt>
        <dd>{leftOnText(person)}</dd>
        <dt>Role</dt>
        <dd>{rolesLine(person.roles)}</dd>
        {otherEmails.length === 0 ? null : (
          <>
            <dt>{otherEmailsLabel(otherEmails.length)}</dt>
            <dd>
              <EmailList emails={otherEmails} />
            </dd>
          </>
        )}
      </>
    )
  }
}

/** More people with the address, told apart by when they left and by what else they have. */
function Holders(handle: Handle<{ email: string; people: readonly RosterPerson[] }>) {
  return () => {
    let { email, people } = handle.props
    return (
      <>
        <dt>{FORMER_HOLDERS_LABEL}</dt>
        <dd>
          <ul mix={factsStyle}>
            {people.map((person) => {
              let otherEmails = person.emails.filter((other) => other !== email)
              return (
                <li>
                  <span>{formerHolderLine(person)}</span>
                  <span mix={factStyle}>{rolesLine(person.roles)}</span>
                  {otherEmails.length === 0 ? null : (
                    <span mix={factStyle}>
                      {otherEmailsLabel(otherEmails.length)}: <EmailList emails={otherEmails} />
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </dd>
      </>
    )
  }
}

/**
 * What the editor decides by: whoever outside the newsroom has the address, what came from it and
 * under what names, and who else on the roster is called so (`16m`, `16u`).
 */
export function SuggestionFacts(handle: Handle<{ suggestion: Suggestion }>) {
  return () => {
    let { contributions, email, formerHolders, namesakes, otherNames, returning, sentNames } =
      handle.props.suggestion
    let shown = contributions.length < MANY ? contributions : contributions.slice(0, SHOWN_OF_MANY)
    let rest = contributions.slice(shown.length)
    let holder = formerHolders.length === 1 ? formerHolders[0]! : null
    let isSinceLeaving = formerHolders.some(({ leftOn }) => leftOn !== null)
    /* Then the card's title is no name of what was sent. */
    let isNamedOtherwise = returning !== null && otherNames.length === sentNames.length
    return (
      <DetailList>
        {holder === null ? null : <Holder email={email} person={holder} />}
        {formerHolders.length < 2 ? null : <Holders email={email} people={formerHolders} />}
        <dt>{contributionsLabel(contributions.length, isSinceLeaving)}</dt>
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
            <dt>
              {isNamedOtherwise
                ? sentNamesLabel(otherNames.length, contributions.length)
                : OTHER_NAMES_LABEL}
            </dt>
            <dd>{otherNames.join(', ')}</dd>
          </>
        )}
        {namesakes.length === 0 ? null : (
          <>
            <dt>{NAMESAKES_LABEL}</dt>
            <dd>
              <Namesakes people={namesakes} />
            </dd>
          </>
        )}
      </DetailList>
    )
  }
}

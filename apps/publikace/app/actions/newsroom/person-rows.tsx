import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ChangeTint } from '@vednemesicnik/ui/public/change-tint/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { MARKED_BLOCK_ATTRIBUTE, MARKED_BLOCK_ROOM } from '@vednemesicnik/ui/public/marked-block.ts'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import {
  EDIT_PERSON_LABEL,
  LEAVE_LABELS,
  NO_EMAILS,
  NO_ROLES,
  NOT_ON_WEB,
  personMenuLabel,
  REMOVE_PERSON_LABEL,
  UNKNOWN_DAY,
} from '../../domain/roster-list.ts'
import { type RosterPerson, stateOf } from '../../domain/roster.ts'
import { formatPlainDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { type ListView, withView } from './list-address.ts'

/* The drawing's tracks (`16a`); with three gaps of 12 px and the row's 2 × 8 px their minimums
   fit beside the panel in a 1024 px window. */
export const COLUMNS = 'minmax(240px, 1.4fr) minmax(200px, 1fr) 120px 44px'

const quietStyle = css({ color: 'var(--text-tertiary)' })

const rolesStyle = css({ minWidth: 0, overflowWrap: 'anywhere' })

const noRolesStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const notOnWebStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/* Each address on a line of its own, as far from the next as the first is from the name. */
const emailsStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const phoneRowStyle = css({
  alignItems: 'start',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  fontSize: '14px',
  gap: '12px',
  gridTemplateColumns: 'minmax(0, 1fr) 44px',
  lineHeight: 1.45,
  padding: '14px 0',
  ...MARKED_BLOCK_ROOM,

  '&:first-child': { borderTop: '1px solid var(--border)' },
})

const phonePersonStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

const phoneNameStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 600,
  textDecoration: 'none',
  width: 'fit-content',

  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

const phoneEmailsStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

function editHref(person: RosterPerson, view: ListView): string {
  return withView(routes.newsroom.askEdit.href({ id: person.id }), view)
}

/** The „⋯“ of a row (`16b`): the form, the other state at once, and the erasure for administrators. */
function personItems(person: RosterPerson, view: ListView, isAdmin: boolean): ActionMenuItem[] {
  let state = stateOf(person)
  let ids = { id: person.id }
  let items: ActionMenuItem[] = [
    { href: editHref(person, view), isSameTab: true, label: EDIT_PERSON_LABEL },
    {
      action: withView(routes.newsroom.setState.href(ids), view),
      csrfToken: getCsrfToken(getContext()),
      fields: { to: state === 'newsroom' ? 'former' : 'newsroom' },
      keepsScroll: true,
      label: LEAVE_LABELS[state],
    },
  ]
  if (!isAdmin) return items
  return [
    ...items,
    { isSeparator: true },
    {
      href: withView(routes.newsroom.askRemove.href(ids), view),
      isSameTab: true,
      label: REMOVE_PERSON_LABEL,
      tone: 'danger',
    },
  ]
}

function rolesText(person: RosterPerson): string | null {
  return person.roles.length === 0 ? null : person.roles.map(({ name }) => name).join(', ')
}

/** The person's addresses, each on a line of its own, or the word for none. */
export function Emails(handle: Handle<{ emails: readonly string[] }>) {
  return () => {
    let { emails } = handle.props
    if (emails.length === 0) return <span mix={quietStyle}>{NO_EMAILS}</span>
    return (
      <span mix={emailsStyle}>
        {emails.map((email) => (
          <EmailAddress email={email} />
        ))}
      </span>
    )
  }
}

type PersonRowProps = {
  isAdmin: boolean
  isChanged: boolean
  /** The focus is on the name: the person just changed, or whoever took their place (`16y`). */
  isFocused: boolean
  person: RosterPerson
  view: ListView
}

/** `16a`: a person in the table. */
export function PersonRow(handle: Handle<PersonRowProps & { isLast: boolean }>) {
  return () => {
    let { isAdmin, isChanged, isFocused, isLast, person, view } = handle.props
    let roles = rolesText(person)
    let since = person.isInNewsroom ? person.joinedOn : person.leftOn
    return (
      <TableRow columns={COLUMNS} isChanged={isChanged} isLast={isLast}>
        <TableRowTitle
          href={editHref(person, view)}
          isFocused={isFocused}
          sub={<Emails emails={person.emails} />}
          title={person.name}
        />
        {roles === null ? (
          <span mix={noRolesStyle} role="cell">
            <span mix={quietStyle}>{NO_ROLES}</span>
            {person.isInNewsroom ? <span mix={notOnWebStyle}>{NOT_ON_WEB}</span> : null}
          </span>
        ) : (
          <span mix={rolesStyle} role="cell">
            {roles}
          </span>
        )}
        {since === null ? (
          <span mix={quietStyle} role="cell">
            {UNKNOWN_DAY}
          </span>
        ) : (
          <TabularFigure role="cell">{formatPlainDate(since)}</TabularFigure>
        )}
        <span role="cell">
          <ActionMenu
            items={personItems(person, view, isAdmin)}
            label={personMenuLabel(person.name)}
          />
        </span>
      </TableRow>
    )
  }
}

/** `16d`: the name, the roles and the addresses; the date is in the form. */
export function PhoneRow(handle: Handle<PersonRowProps>) {
  return () => {
    let { isAdmin, isChanged, isFocused, person, view } = handle.props
    let roles = rolesText(person)
    return (
      <ChangeTint
        hasOverhang
        isChanged={isChanged}
        mix={phoneRowStyle}
        {...{ [MARKED_BLOCK_ATTRIBUTE]: '' }}
      >
        <div mix={phonePersonStyle}>
          <a
            autofocus={isFocused ? true : undefined}
            href={editHref(person, view)}
            mix={phoneNameStyle}
          >
            {person.name}
          </a>
          {roles === null ? (
            <span mix={quietStyle}>
              {person.isInNewsroom ? `${NO_ROLES}, ${NOT_ON_WEB}` : NO_ROLES}
            </span>
          ) : (
            <span>{roles}</span>
          )}
          <span mix={phoneEmailsStyle}>
            <Emails emails={person.emails} />
          </span>
        </div>
        <ActionMenu
          items={personItems(person, view, isAdmin)}
          label={personMenuLabel(person.name)}
        />
      </ChangeTint>
    )
  }
}

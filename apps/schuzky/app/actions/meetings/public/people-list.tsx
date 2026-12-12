import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'

import { GUEST_NOTE, type InvitedPerson, isOnDomainOf } from '../../../domain/public/invitees.ts'

/** Somebody in a list of people, with what is worth knowing about them beside the address. */
export type ListedPerson = InvitedPerson & { note?: string }

export type PeopleListProps = {
  /** Without the `@`: anybody outside it votes through a personal link. */
  domain: string
  people: readonly ListedPerson[]
}

const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '10px',
  listStyle: 'none',
  margin: 0,
  padding: 0,
})

const rowStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '10px',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
})

const textStyle = css({
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

const metaStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

/** The people behind _Zobrazit_ (`12b`, `14l`): the avatar beside the name, the address under it. */
export function PeopleList(handle: Handle<PeopleListProps>) {
  return () => {
    let { domain, people } = handle.props
    return (
      <ul mix={listStyle} role="list">
        {people.map(({ email, name, note }) => {
          let notes = [note, isOnDomainOf(email, domain) ? undefined : GUEST_NOTE]
            .filter((part) => part !== undefined)
            .join(' · ')
          let address = <EmailAddress email={email} />
          return (
            <li key={email} mix={rowStyle}>
              <Avatar name={name ?? email} size={28} />
              <span mix={textStyle}>
                <span>{name ?? address}</span>
                {name === null && notes === '' ? null : (
                  <span mix={metaStyle}>
                    {name === null ? null : address}
                    {name === null || notes === '' ? null : ' · '}
                    {notes}
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    )
  }
}

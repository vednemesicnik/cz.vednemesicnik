import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Disclosure } from '@vednemesicnik/ui/public/disclosure/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'

import type { WithoutVote as WithoutVotePeople } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { DATES_TEXT, MANY_NAMES, peopleCount } from './dates-text.ts'
import { PersonNames } from './person-names.tsx'

export type WithoutVoteProps = {
  /** While voting runs, the people named can be reminded. */
  isVoting: boolean
  meetingKey: string
  people: WithoutVotePeople
  /** Why nobody can be reminded now, in place of the button (`14j`). */
  reminderRefusal: string | null
}

const rowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
  '&[data-many]': { alignItems: 'flex-start' },
})

/* It takes the line up to the button, open or shut, so the button stays where it was when the names
   open. The basis is what `Bez hlasu: 19 lidí` needs beside the button in a window of 320 px. */
const foldedStyle = css({ flex: '1 1 140px', minWidth: 0 })

/* As high as the `quiet` line of the `Disclosure` beside it, so the button is centred on that line.
   A sentence of `14j` has the line under it, whatever its length, or the names would open in what is
   left beside it. */
const actionStyle = css({
  '[data-many] > &': {
    alignItems: 'center',
    display: 'flex',
    minHeight: '33px',
    [PHONE]: { minHeight: '44px' },
  },
  '[data-many] > &[data-refused]': { flexBasis: '100%', minHeight: 0 },
})

const namesStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.55,
  margin: 0,
  minWidth: 0,
  '[data-many] &': { fontSize: 'var(--font-size-sm)' },
})

const refusalStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
})

/**
 * Who has not voted at all, for the organiser, and _Připomenout_, which writes to exactly them
 * (`40b`, `14j`): `Bez hlasu: Jakub Novák a Tomáš Dvořák (s účtem), Ondřej Černý (bez účtu).`
 * Nothing when everybody has.
 */
export function WithoutVote(handle: Handle<WithoutVoteProps>) {
  return () => {
    let { isVoting, meetingKey, people, reminderRefusal } = handle.props
    let { domain, guests } = people
    let count = domain.length + guests.length
    if (count === 0) return null
    let isMany = count >= MANY_NAMES
    let names = (
      <>
        {domain.length === 0 ? null : (
          <>
            <PersonNames people={domain} /> {DATES_TEXT.withAccount}
          </>
        )}
        {domain.length === 0 || guests.length === 0 ? null : ', '}
        {guests.length === 0 ? null : (
          <>
            <PersonNames people={guests} /> {DATES_TEXT.withoutAccount}
          </>
        )}
        .
      </>
    )
    return (
      <div data-many={isMany ? '' : undefined} mix={rowStyle}>
        {isMany ? (
          <Disclosure
            mix={foldedStyle}
            summary={peopleCount(DATES_TEXT.withoutVote, count)}
            variant="quiet"
          >
            <p mix={namesStyle}>{names}</p>
          </Disclosure>
        ) : (
          <p mix={namesStyle}>
            {DATES_TEXT.withoutVote}: {names}
          </p>
        )}
        {!isVoting ? null : (
          <div data-refused={reminderRefusal === null ? undefined : ''} mix={actionStyle}>
            {reminderRefusal === null ? (
              <form action={routes.meetings.remind.href({ key: meetingKey })} method="post">
                <CsrfField />
                <Button size="sm" type="submit" variant="outline">
                  Připomenout
                </Button>
              </form>
            ) : (
              <p mix={refusalStyle}>{reminderRefusal}</p>
            )}
          </div>
        )}
      </div>
    )
  }
}

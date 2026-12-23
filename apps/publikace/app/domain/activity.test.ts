import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { activePeople } from './activity.ts'
import type { RosterPerson } from './roster.ts'

const BEGINS_ON = Temporal.PlainDate.from('2027-09-01')
const CONTRIBUTIONS_SINCE = Temporal.PlainDate.from('2027-06-01')

type Candidate = Parameters<typeof activePeople>[0]['people'][number]
type Sent = Parameters<typeof activePeople>[0]['contributions'][number]

function person(name: string, rest: Partial<Candidate> = {}): Candidate {
  return {
    confirmedOn: null,
    emails: [],
    id: name,
    isInNewsroom: true,
    joinedOn: null,
    name,
    ...rest,
  }
}

function sent(name: string, email: string, at = '2027-06-20T10:00:00Z'): Sent {
  return { at: Temporal.Instant.from(at), email, name }
}

function active(people: readonly Candidate[], ...contributions: Sent[]): string[] {
  return [
    ...activePeople({
      answered: new Set(['answered']),
      beginsOn: BEGINS_ON,
      contributions,
      contributionsSince: CONTRIBUTIONS_SINCE,
      people,
    }),
  ]
}

function date(value: string): RosterPerson['confirmedOn'] {
  return Temporal.PlainDate.from(value)
}

describe('who is active in a round', () => {
  it('counts whoever joined, was added, returned or accepted since a year before it', () => {
    assert.deepEqual(
      active([
        person('joined', { joinedOn: date('2026-09-01') }),
        person('returned', { confirmedOn: date('2026-09-01'), joinedOn: date('2022-09-01') }),
        person('returned during it', { confirmedOn: date('2027-10-05') }),
        person('joined before', { joinedOn: date('2026-08-31') }),
        person('returned before', { confirmedOn: date('2026-08-31') }),
        person('nothing known'),
      ]),
      ['joined', 'returned', 'returned during it'],
    )
  })

  it('counts whoever answered that they are still in, while they are', () => {
    assert.deepEqual(active([person('answered')]), ['answered'])
    assert.deepEqual(active([person('answered', { isInNewsroom: false })]), [])
  })

  it('counts what came from any of the person’s addresses, by the day in Prague', () => {
    let eva = person('Eva Adamová', { emails: ['eva@external.test', 'adamova@external.test'] })
    assert.deepEqual(active([eva], sent('E. A.', ' Adamova@external.test ')), [eva.id])
    assert.deepEqual(active([eva], sent('Eva Adamová', eva.emails[0]!, '2027-05-31T22:30:00Z')), [
      eva.id,
    ])
    assert.deepEqual(active([eva], sent('Eva Adamová', eva.emails[0]!, '2027-05-31T21:30:00Z')), [])
    assert.deepEqual(active([eva], sent('Eva Adamová', 'nekdo@external.test')), [])
  })

  it('counts what came from a shared address for the one whose name it carries, else for nobody', () => {
    let emails = ['benesovi@external.test']
    let lucie = person('Lucie Benešová', { emails })
    let filip = person('Filip Beneš', { emails })
    assert.deepEqual(active([lucie, filip], sent('lucie benesova', emails[0]!)), [lucie.id])
    assert.deepEqual(active([lucie, filip], sent('Rodina Benešova', emails[0]!)), [])
    assert.deepEqual(
      active([lucie, person('Lucie Benesova', { emails })], sent('Lucie Benešová', emails[0]!)),
      [],
    )
  })

  it('tells apart only those in the newsroom, and never counts anybody outside it', () => {
    let emails = ['benesovi@external.test']
    let lucie = person('Lucie Benešová', { emails })
    let filip = person('Filip Beneš', {
      confirmedOn: date('2027-07-01'),
      emails,
      isInNewsroom: false,
    })
    assert.deepEqual(active([lucie, filip], sent('Rodina Benešova', emails[0]!)), [lucie.id])
  })
})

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
    cameOn: null,
    emails: [],
    id: name,
    isInNewsroom: true,
    joinedOn: null,
    ...rest,
  }
}

function sent(email: string, at = '2027-06-20T10:00:00Z'): Sent {
  return { at: Temporal.Instant.from(at), email }
}

function reasons(people: readonly Candidate[], ...contributions: Sent[]) {
  return activePeople({
    answered: new Set(['answered']),
    beginsOn: BEGINS_ON,
    contributions,
    contributionsSince: CONTRIBUTIONS_SINCE,
    people,
  })
}

function active(...given: Parameters<typeof reasons>): string[] {
  return [...reasons(...given).keys()]
}

function date(value: string): RosterPerson['cameOn'] {
  return Temporal.PlainDate.from(value)
}

describe('who is active in a round', () => {
  it('counts whoever joined, was added, returned or accepted since a year before it', () => {
    assert.deepEqual(
      active([
        person('joined', { joinedOn: date('2026-09-01') }),
        person('returned', { cameOn: date('2026-09-01'), joinedOn: date('2022-09-01') }),
        person('returned during it', { cameOn: date('2027-10-05') }),
        person('joined before', { joinedOn: date('2026-08-31') }),
        person('returned before', { cameOn: date('2026-08-31') }),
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
    assert.deepEqual(active([eva], sent(' Adamova@external.test ')), [eva.id])
    assert.deepEqual(active([eva], sent(eva.emails[0]!, '2027-05-31T22:30:00Z')), [eva.id])
    assert.deepEqual(active([eva], sent(eva.emails[0]!, '2027-05-31T21:30:00Z')), [])
    assert.deepEqual(active([eva], sent('nekdo@external.test')), [])
  })

  it('never counts anybody outside the newsroom by what they sent', () => {
    let filip = person('Filip Beneš', { emails: ['filip@external.test'], isInNewsroom: false })
    assert.deepEqual(active([filip], sent('filip@external.test')), [])
  })
  it('says why, what they sent before how they came and that before an answer', () => {
    let emails = ['eva@external.test']
    let cameOn = date('2027-02-01')
    let why = (...given: Parameters<typeof reasons>) => [...reasons(...given).values()]
    assert.deepEqual(why([person('answered', { cameOn, emails })], sent(emails[0]!)), [
      'contributed',
    ])
    assert.deepEqual(why([person('answered', { cameOn, emails })]), ['came'])
    assert.deepEqual(why([person('answered', { emails })]), ['answered'])
  })
})

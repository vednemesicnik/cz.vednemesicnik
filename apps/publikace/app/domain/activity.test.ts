import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { activePeople, activitySince } from './activity.ts'
import type { RosterPerson } from './roster.ts'

const SINCE = Temporal.PlainDate.from('2027-06-01')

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
  return [...activePeople({ contributions, people, since: SINCE })]
}

function date(value: string): RosterPerson['confirmedOn'] {
  return Temporal.PlainDate.from(value)
}

function issue(startedAt: string, closedAt: string | null) {
  return {
    closedAt: closedAt === null ? null : Temporal.Instant.from(closedAt),
    startedAt: Temporal.Instant.from(startedAt),
  }
}

function since(...issues: ReturnType<typeof issue>[]): string {
  return activitySince(2027, issues).toString()
}

describe('the first day that counts in a year’s round', () => {
  it('is the day the preparation of the issue closed last before September began', () => {
    let winter = issue('2026-11-20T09:00:00Z', '2027-02-10T09:00:00Z')
    let spring = issue('2027-02-15T09:00:00Z', '2027-05-20T09:00:00Z')
    assert.equal(since(spring, winter), '2027-02-15')
    /* The order they were closed in decides, not the one they were started in. */
    assert.equal(since(spring, issue('2026-11-20T09:00:00Z', '2027-06-10T09:00:00Z')), '2026-11-20')
    assert.equal(since(winter, issue('2027-03-01T09:00:00Z', null)), '2026-11-20')
  })

  it('reads both days in Prague, and leaves out an issue closed in September', () => {
    let winter = issue('2026-11-20T23:30:00Z', '2027-02-10T09:00:00Z')
    assert.equal(since(winter), '2026-11-21')
    assert.equal(since(winter, issue('2027-03-01T09:00:00Z', '2027-08-31T21:30:00Z')), '2027-03-01')
    assert.equal(since(winter, issue('2027-03-01T09:00:00Z', '2027-08-31T22:30:00Z')), '2026-11-21')
  })

  it('is never later than 1 June, also without a closed issue, nor before last September', () => {
    assert.equal(since(), '2027-06-01')
    assert.equal(since(issue('2027-03-01T09:00:00Z', null)), '2027-06-01')
    assert.equal(since(issue('2027-06-20T09:00:00Z', '2027-08-20T09:00:00Z')), '2027-06-01')
    assert.equal(since(issue('2026-03-01T09:00:00Z', '2026-10-20T09:00:00Z')), '2026-09-01')
  })
})

describe('who is active before a year’s question', () => {
  it('counts a day of joining and a day confirmed from the first day, not one before it', () => {
    assert.deepEqual(
      active([
        person('joined', { joinedOn: date('2027-06-01') }),
        person('confirmed', { confirmedOn: date('2027-06-01'), joinedOn: date('2022-09-01') }),
        person('joined before', { joinedOn: date('2027-05-31') }),
        person('confirmed before', { confirmedOn: date('2027-05-31') }),
        person('nothing known'),
      ]),
      ['joined', 'confirmed'],
    )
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

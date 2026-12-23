import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { findCandidates } from './enrolment.ts'
import type { RosterPerson } from './roster.ts'

function person(name: string, ...emails: string[]): RosterPerson {
  return {
    changedAt: Temporal.Instant.from('2026-12-22T09:00:00Z'),
    changedBy: null,
    confirmedOn: null,
    emails,
    id: `${name} ${emails.join(' ')}`,
    isInNewsroom: true,
    joinedOn: null,
    leftOn: null,
    name,
    roles: [],
  }
}

const APPLICANT = { email: 'novakovi@external.test', name: 'Jan Novák' }

function found(...people: RosterPerson[]): string[] {
  return findCandidates(people, APPLICANT).map(({ match, person: { name } }) => `${name}: ${match}`)
}

describe('whom on the roster an applicant may be', () => {
  it('puts the same name and address first, then the address, then the name', () => {
    assert.deepEqual(
      found(
        person('Jan Novák', 'jan@vednemesicnik.test'),
        person('Tomáš Novák', APPLICANT.email),
        person('Eva Adamová', APPLICANT.email),
        person('Jan Novák', 'jan.novak@external.test', APPLICANT.email),
        person('Petr Malý', 'petr.maly@external.test'),
      ),
      ['Jan Novák: both', 'Eva Adamová: email', 'Tomáš Novák: email', 'Jan Novák: name'],
    )
  })

  it('takes a name for the same whatever its diacritics, case and spaces', () => {
    assert.deepEqual(found(person('jan  NOVAK', APPLICANT.email)), ['jan  NOVAK: both'])
    assert.deepEqual(found(person('Novák Jan')), [])
  })
})

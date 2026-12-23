import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { activityFacts, activityWarning, roundsLine } from './activity-overview-text.ts'
import type { RosterPerson } from './roster.ts'

const date = (value: string) => Temporal.PlainDate.from(value)
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

const PEOPLE = ['Eva Adamová', 'Ondřej Beneš', 'Klára Dvořáková'].map((name) => ({
  dropsFrom: date('2027-11-24'),
  name,
}))

function warningOf(count: number): { text: string; title: string } {
  let more = Array.from({ length: Math.max(0, count - 3) }, () => PEOPLE[0]!)
  let { text, title } = activityWarning([...PEOPLE, ...more].slice(0, count))
  return { text: plain(text), title: plain(title) }
}

describe('activityWarning', () => {
  it('names one person with their day', () => {
    let { text, title } = warningOf(1)
    assert.equal(title, 'Pokud neodpoví, bude 1 člověk mimo redakci')
    assert.match(text, /^Eva Adamová od 24\. 11\. 2027\. Když/)
  })

  it('names up to three people with the nearest day', () => {
    let { text, title } = warningOf(3)
    assert.equal(title, 'Pokud neodpoví, budou 3 lidé mimo redakci')
    assert.match(
      text,
      /^Eva Adamová, Ondřej Beneš a Klára Dvořáková\. Nejbližší termín je 24\. 11\. 2027\. Když/,
    )
  })

  it('only counts more of them', () => {
    assert.equal(warningOf(4).title, 'Pokud neodpoví, budou 4 lidé mimo redakci')
    assert.equal(warningOf(5).title, 'Pokud neodpoví, bude 5 lidí mimo redakci')
    assert.match(warningOf(10).text, /^Nejdřív od 24\. 11\. 2027\. Když/)
  })
})

describe('roundsLine', () => {
  it('says the round that runs and the next one', () => {
    assert.equal(
      plain(roundsLine(date('2027-09-01'))),
      'Aktuální dotaz: 1. 9. 2027 · Další dotaz: 1. 3. 2028',
    )
  })
})

describe('activityFacts', () => {
  /* The job tries such a notice every day, so its thirty days have not begun. */
  it('says that the notice of a drop has not left, however long ago the drop was', () => {
    let person: RosterPerson = {
      cameOn: null,
      changedAt: Temporal.Instant.from('2027-11-24T08:00:00Z'),
      changedBy: null,
      emails: ['eva@external.test'],
      id: 'eva',
      isInNewsroom: false,
      joinedOn: null,
      leftOn: date('2027-11-23'),
      name: 'Eva Adamová',
      roles: [],
    }
    let lastFactOn = (today: string, isTold: boolean) =>
      activityFacts(
        {
          begunOn: null,
          person,
          roundId: null,
          state: {
            isTold,
            kind: 'dropped',
            outsideSince: date('2027-11-24'),
            returnsUntil: date('2027-12-24'),
          },
        },
        { current: date('2027-09-01'), filter: 'outside', today: date(today) },
      ).at(-1)
    for (let today of ['2027-11-28', '2028-02-01']) {
      assert.match(lastFactOn(today, false)?.note ?? '', /se nepotvrdilo$/)
    }
    assert.equal(plain(lastFactOn('2027-12-24', true)?.value ?? ''), '24. 12. 2027')
    assert.equal(plain(lastFactOn('2027-12-25', true)?.value ?? ''), 'jen v soupisce')
  })
})

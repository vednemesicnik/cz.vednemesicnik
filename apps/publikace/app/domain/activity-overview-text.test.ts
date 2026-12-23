import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { activityWarning, roundsLine } from './activity-overview-text.ts'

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

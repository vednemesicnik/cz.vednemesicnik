import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { doneLead, recordKept, waitingLead } from './activity-text.ts'

const NAME = 'Klára Dvořáková'
const LEFT_ON = Temporal.PlainDate.from('2027-12-07')

/** The sentences with their non-breaking spaces plain. */
function plain(text: string): string {
  return text.replaceAll('\u00a0', ' ')
}

describe('the words of the activity question’s page', () => {
  it('speaks of the web only to somebody with a role, since nobody else is on it', () => {
    let said = (hasRoles: boolean) =>
      [
        waitingLead('leave', { hasRoles, leftOn: null }),
        waitingLead('return', { hasRoles, leftOn: LEFT_ON }),
        doneLead('leave', { hasRoles, leftOn: LEFT_ON, name: NAME }),
        doneLead('return', { hasRoles, leftOn: null, name: NAME }),
      ].map(plain)

    for (let text of said(true)) assert.match(text, /na webu/)
    for (let text of said(false)) assert.doesNotMatch(text, /na webu/)
  })

  it('names the roles among what is kept only to somebody who has some', () => {
    assert.match(plain(recordKept(true).before), /^Vaše jméno, role a e-mailové adresy /)
    assert.match(plain(recordKept(false).before), /^Vaše jméno a e-mailové adresy /)
  })

  it('leaves the day out where the roster does not know it', () => {
    let known = plain(waitingLead('return', { hasRoles: false, leftOn: LEFT_ON }))
    assert.match(known, /Od 7\. 12\. 2027 vás proto vedeme mimo redakci\./)
    let unknown = plain(waitingLead('return', { hasRoles: false, leftOn: null }))
    assert.match(unknown, /Proto vás teď vedeme mimo redakci\./)

    let done = plain(doneLead('leave', { hasRoles: false, leftOn: null, name: NAME }))
    assert.equal(done, 'Klára Dvořáková je mimo redakci.')
  })
})

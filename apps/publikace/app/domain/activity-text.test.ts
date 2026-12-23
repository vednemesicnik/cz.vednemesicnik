import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  AFTER_LEAVING,
  CONFIRM_LABEL,
  DONE_TITLE,
  doneLead,
  expiredText,
  OTHER_ANSWER,
  recordKept,
  RETURN_NOT_WANTED,
  UNUSABLE_TEXT,
  WAITING_TITLE,
  waitingLead,
} from './activity-text.ts'

const NAME = 'Klára Dvořáková'
const OUTSIDE_SINCE = Temporal.PlainDate.from('2027-12-07')

/** The sentences with their non-breaking spaces plain. */
function plain(text: string): string {
  return text.replaceAll('\u00a0', ' ')
}

describe('the words of the activity question’s page', () => {
  it('never tells the person asked that they are, or are not, v redakci', () => {
    let answers = ['leave', 'return', 'stay'] as const
    let texts = [
      ...answers.flatMap((answer) => [
        WAITING_TITLE[answer],
        CONFIRM_LABEL[answer],
        DONE_TITLE[answer],
        expiredText(answer, OUTSIDE_SINCE).before,
        ...[OUTSIDE_SINCE, null].flatMap((outsideSince) => [
          waitingLead(answer, { hasRoles: true, outsideSince }),
          doneLead(answer, { hasRoles: true, outsideSince, name: NAME }),
        ]),
      ]),
      ...Object.values(OTHER_ANSWER).flatMap(({ label, text }) => [label, text]),
      ...AFTER_LEAVING.map(({ before }) => before),
      recordKept(true).before,
      RETURN_NOT_WANTED,
      UNUSABLE_TEXT.before,
    ]
    /* The web's page is named with a capital. */
    for (let text of texts) assert.doesNotMatch(plain(text), /redakc/)
  })

  it('speaks of the web only to somebody with a role, since nobody else is on it', () => {
    let said = (hasRoles: boolean) =>
      [
        waitingLead('leave', { hasRoles, outsideSince: null }),
        waitingLead('return', { hasRoles, outsideSince: OUTSIDE_SINCE }),
        doneLead('leave', { hasRoles, outsideSince: OUTSIDE_SINCE, name: NAME }),
        doneLead('return', { hasRoles, outsideSince: null, name: NAME }),
      ].map(plain)

    for (let text of said(true)) assert.match(text, /na webu/)
    for (let text of said(false)) assert.doesNotMatch(text, /na webu/)
  })

  it('names the roles among what is kept only to somebody who has some', () => {
    assert.match(plain(recordKept(true).before), /^Vaše jméno, role a e-mailové adresy /)
    assert.match(plain(recordKept(false).before), /^Vaše jméno a e-mailové adresy /)
  })

  it('leaves the day out where the roster does not know it', () => {
    let known = plain(waitingLead('return', { hasRoles: false, outsideSince: OUTSIDE_SINCE }))
    assert.match(known, /Od 7\. 12\. 2027 vás proto už nepočítáme do týmu Vedneměsíčníku\./)
    let unknown = plain(waitingLead('return', { hasRoles: false, outsideSince: null }))
    assert.match(unknown, /Proto vás teď nepočítáme do týmu Vedneměsíčníku\./)

    let done = plain(doneLead('leave', { hasRoles: false, outsideSince: null, name: NAME }))
    assert.equal(done, 'Klára Dvořáková už není součástí týmu Vedneměsíčníku.')
  })
})

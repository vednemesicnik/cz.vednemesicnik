import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { readActivityLink } from '../auth/activity-link.server.ts'
import type { ActivityEmail } from '../domain/activity-email-text.ts'
import { textOf } from '../plain-text.ts'
import { activityEmail } from './activity-email.server.ts'

const SECRET = 'the-activity-secret-of-the-test-0000'
const SETUP = {
  domain: 'vednemesicnik.test',
  linkSecret: SECRET,
  origin: 'https://publikace.vednemesicnik.test',
}
const ROUND = newRowId()
const COMMON = {
  hasRoles: true,
  noticeId: 'notice-1',
  roundId: ROUND,
  to: 'tomas@external.test',
}
const date = (value: string) => Temporal.PlainDate.from(value)
const askedOn = date('2027-09-15')

const QUESTION: ActivityEmail = { ...COMMON, step: 'question' }
const FIRST: ActivityEmail = { ...COMMON, askedOn, isFirst: true, step: 'first-reminder' }
const SECOND: ActivityEmail = { ...COMMON, askedOn, isFirst: false, step: 'second-reminder' }
const WARNING: ActivityEmail = {
  ...COMMON,
  askedOn,
  dropsFrom: date('2027-12-08'),
  step: 'final-warning',
}
const DROP: ActivityEmail = {
  ...COMMON,
  outsideSince: date('2027-12-08'),
  returnsUntil: date('2028-01-07'),
  step: 'drop',
}
const EVERY = [QUESTION, FIRST, SECOND, WARNING, DROP]

const plain = (text: string) => text.replaceAll('\u00a0', ' ')
const bodyOf = (email: ActivityEmail) => plain(textOf(activityEmail(email, SETUP).htmlBody))
const subjectOf = (email: ActivityEmail) => activityEmail(email, SETUP).subject

function answersOf(email: ActivityEmail): (string | undefined)[] {
  let html = activityEmail(email, SETUP).htmlBody
  return [
    ...html.matchAll(/href="https:\/\/publikace\.vednemesicnik\.test\/l\/([\w-]+)\/activity"/g),
  ].map(([, token = '']) => {
    let link = readActivityLink(SECRET, token)
    assert.equal(link?.roundId, ROUND)
    return link?.answer
  })
}

describe('the e-mails of the activity question', () => {
  it('go under the key of their notice and are answered to the newsroom', () => {
    for (let email of EVERY) {
      let message = activityEmail(email, SETUP)
      assert.equal(message.idempotencyKey, 'notice-1')
      assert.equal(message.replyTo, 'redakce@vednemesicnik.test')
      assert.equal(message.to, 'tomas@external.test')
    }
  })

  it('take either answer until the drop, and only the return after it', () => {
    for (let email of [QUESTION, FIRST, SECOND, WARNING]) {
      assert.deepEqual(answersOf(email), ['stay', 'leave'], email.step)
    }
    assert.deepEqual(answersOf(DROP), ['return'])
  })

  it('never say of the person asked that they are, or are not, v redakci', () => {
    for (let email of EVERY) assert.doesNotMatch(bodyOf(email), /v redakci|mimo redakci/i)
  })

  it('say what will happen, and from when, only in the warning', () => {
    for (let email of [QUESTION, FIRST, SECOND]) {
      assert.doesNotMatch(bodyOf(email) + subjectOf(email), /přestaneme/, email.step)
    }
    assert.match(subjectOf(WARNING), /8\. 12\. 2027/)
    assert.match(bodyOf(WARNING), /před 8\. 12\. 2027\. Pokud .* přestaneme vás počítat do týmu/)
    assert.match(activityEmail(WARNING, SETUP).htmlBody, /<strong>8\.\s12\.\s2027<\/strong>/)
  })

  it('have a plain subject, without a non-breaking space', () => {
    for (let email of EVERY) assert.doesNotMatch(subjectOf(email), /\u00a0/, email.step)
  })

  it('count the reminders by those that were sent', () => {
    assert.notEqual(subjectOf(FIRST), subjectOf(SECOND))
    assert.match(bodyOf(SECOND), /ještě jednou k dotazu z 15\. 9\. 2027/)
    let onlyOne: ActivityEmail = { ...COMMON, askedOn, isFirst: true, step: 'second-reminder' }
    assert.equal(subjectOf(onlyOne), subjectOf(FIRST))
    assert.equal(bodyOf(onlyOne), bodyOf(FIRST))
  })

  it('speak of the web and of roles only to somebody with a role', () => {
    for (let email of EVERY) {
      assert.doesNotMatch(bodyOf({ ...email, hasRoles: false }), /na webu|\brole\b/, email.step)
    }
    assert.match(bodyOf(WARNING), /na webu/)
    assert.match(bodyOf(DROP), /na webu/)
  })

  it('tell whoever was dropped since when, until when they can return, and what is kept', () => {
    let body = bodyOf(DROP)
    assert.match(body, /8\. 12\. 2027/)
    assert.match(body, /7\. 1\. 2028/)
    assert.match(body, /udaje@vednemesicnik\.test/)
  })
})

import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import {
  HONEYPOT_FIELD,
  STAMP_FIELD,
} from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { isPersonsSend, signFormStamp } from './form-stamp.server.ts'

const PURPOSE = 'test-form-drawn:'

const SECRETS = ['the-newest-secret-of-the-test-0000000']
const DRAWN = Temporal.Instant.from('2026-12-08T09:00:00Z')

function formOf(fields: Record<string, string>): FormData {
  let form = new FormData()
  for (let [name, value] of Object.entries(fields)) form.set(name, value)
  return form
}

function sentAfter(seconds: number, fields: Record<string, string>, secrets = SECRETS): boolean {
  return isPersonsSend(
    formOf(fields),
    PURPOSE,
    secrets,
    DRAWN.add({ milliseconds: seconds * 1000 }),
  )
}

describe('the form’s honeypot', () => {
  let stamp = signFormStamp(PURPOSE, SECRETS, DRAWN)

  it('lets through a form sent a second or more after it was drawn, the field left empty', () => {
    assert.equal(sentAfter(1, { [STAMP_FIELD]: stamp }), true)
    assert.equal(sentAfter(3600, { [HONEYPOT_FIELD]: '', [STAMP_FIELD]: stamp }), true)
  })

  it('refuses a form sent sooner than a person could fill it', () => {
    assert.equal(sentAfter(0, { [STAMP_FIELD]: stamp }), false)
    assert.equal(sentAfter(0.999, { [STAMP_FIELD]: stamp }), false)
  })

  it('refuses a form drawn in the future', () => {
    assert.equal(sentAfter(-60, { [STAMP_FIELD]: stamp }), false)
  })

  it('refuses a form with the hidden field filled', () => {
    assert.equal(
      sentAfter(60, { [HONEYPOT_FIELD]: '+420 777 000 000', [STAMP_FIELD]: stamp }),
      false,
    )
  })

  it('refuses a missing, malformed or forged stamp', () => {
    let [, signed] = stamp.split('.')
    let earlier = String(DRAWN.subtract({ hours: 1 }).epochMilliseconds)
    for (let forged of [
      '',
      'now',
      String(DRAWN.epochMilliseconds),
      `${earlier}.${signed}`,
      signFormStamp(PURPOSE, ['a-secret-the-app-never-had-00000000'], DRAWN),
      `${'9'.repeat(16)}.${signed}`,
    ]) {
      assert.equal(sentAfter(60, { [STAMP_FIELD]: forged }), false, forged)
    }
    assert.equal(sentAfter(60, {}), false)
  })

  it('keeps a form drawn before the secret’s rotation', () => {
    let rotated = ['the-next-secret-of-the-test-00000000', ...SECRETS]
    assert.equal(sentAfter(60, { [STAMP_FIELD]: stamp }, rotated), true)
    assert.equal(
      sentAfter(60, { [STAMP_FIELD]: signFormStamp(PURPOSE, rotated, DRAWN) }, SECRETS),
      false,
    )
  })

  it('refuses a stamp signed for another form', () => {
    let other = signFormStamp('another-form-drawn:', SECRETS, DRAWN)
    assert.equal(sentAfter(60, { [STAMP_FIELD]: other }), false)
  })
})

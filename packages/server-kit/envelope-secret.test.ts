import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { ENVELOPE_SECRET_MIN_LENGTH, envelopeSecret } from './envelope-secret.ts'

describe('envelopeSecret', () => {
  it('gives the secret, and nothing for a variable unset or empty', () => {
    let secret = 's'.repeat(ENVELOPE_SECRET_MIN_LENGTH)
    assert.equal(envelopeSecret({ SOURCE_SECRET_PORTAL: secret }, 'SOURCE_SECRET_PORTAL'), secret)
    assert.equal(envelopeSecret({}, 'SOURCE_SECRET_PORTAL'), null)
    assert.equal(envelopeSecret({ SOURCE_SECRET_PORTAL: '' }, 'SOURCE_SECRET_PORTAL'), null)
  })

  it('refuses a secret shorter than 32 characters in Czech', () => {
    let short = 's'.repeat(ENVELOPE_SECRET_MIN_LENGTH - 1)
    assert.throws(() => envelopeSecret({ STATUS_SECRET_SCHUZKY: short }, 'STATUS_SECRET_SCHUZKY'), {
      message: 'STATUS_SECRET_SCHUZKY musí mít aspoň 32 znaků.',
    })
  })
})

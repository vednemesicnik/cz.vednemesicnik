import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { mailSendEndpoint, publicMailPerDay } from './environment.ts'

describe('mailSendEndpoint', () => {
  it('requires both variables in production', () => {
    assert.throws(
      () => mailSendEndpoint({ GAS_MAIL_SEND_URL: 'https://mailer.test/exec' }),
      /GAS_MAIL_SEND_SECRET/,
    )
  })

  it('is null outside production when either is missing', () => {
    assert.equal(
      mailSendEndpoint({ GAS_MAIL_SEND_URL: 'https://mailer.test/exec', NODE_ENV: 'test' }),
      null,
    )
  })

  it('reads both when they are set', () => {
    assert.deepEqual(
      mailSendEndpoint({
        GAS_MAIL_SEND_SECRET: 'secret',
        GAS_MAIL_SEND_URL: 'https://mailer.test/exec',
        NODE_ENV: 'test',
      }),
      { secret: 'secret', url: 'https://mailer.test/exec' },
    )
  })
})

describe('publicMailPerDay', () => {
  it('falls back when unset', () => {
    assert.equal(publicMailPerDay({}, 100), 100)
  })

  it('reads a positive whole number', () => {
    assert.equal(publicMailPerDay({ PUBLIC_MAIL_PER_DAY: '40' }, 100), 40)
  })

  it('refuses anything else, in production and outside it', () => {
    for (let value of ['0', '-3', '2.5', 'many']) {
      assert.throws(
        () => publicMailPerDay({ PUBLIC_MAIL_PER_DAY: value }, 100),
        /PUBLIC_MAIL_PER_DAY/,
      )
      assert.throws(
        () => publicMailPerDay({ NODE_ENV: 'test', PUBLIC_MAIL_PER_DAY: value }, 100),
        /PUBLIC_MAIL_PER_DAY/,
      )
    }
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  DEFAULT_PUBLIC_MAIL_PER_DAY,
  publicMailPerDay,
  statusCallers,
} from './environment.server.ts'

describe('PUBLIC_MAIL_PER_DAY', () => {
  it('is 100 unless the deployment says otherwise', () => {
    assert.equal(publicMailPerDay({}), DEFAULT_PUBLIC_MAIL_PER_DAY)
    assert.equal(DEFAULT_PUBLIC_MAIL_PER_DAY, 100)
    assert.equal(publicMailPerDay({ PUBLIC_MAIL_PER_DAY: '40' }), 40)
    assert.throws(() => publicMailPerDay({ PUBLIC_MAIL_PER_DAY: 'unlimited' }))
  })
})

describe('STATUS_SECRET_<CALLER>', () => {
  let schuzky = 'schuzky-secret-of-at-least-32-chars'
  let ukoly = 'ukoly-secret-of-at-least-32-chars!!'

  it('names a caller after each secret set', () => {
    assert.deepEqual(
      statusCallers({
        NODE_ENV: 'production',
        STATUS_SECRET_UKOLY: ukoly,
        STATUS_SECRET_SCHUZKY: schuzky,
        STATUS_SECRET_PORTAL: '',
        STATUS_SECRET_: schuzky,
        GAS_MAIL_SEND_SECRET: schuzky,
      }),
      [
        { name: 'schuzky', secret: schuzky },
        { name: 'ukoly', secret: ukoly },
      ],
    )
    assert.deepEqual(statusCallers({ NODE_ENV: 'production' }), [])
  })

  it('refuses a secret shorter than 32 characters', () => {
    assert.throws(
      () => statusCallers({ STATUS_SECRET_SCHUZKY: 'short' }),
      /STATUS_SECRET_SCHUZKY musí mít aspoň 32 znaků/,
    )
  })
})

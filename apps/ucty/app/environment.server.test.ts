import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  DEFAULT_PUBLIC_MAIL_PER_DAY,
  entrySources,
  publicMailPerDay,
  statusCallers,
} from './environment.server.ts'

describe('ENTRY_SOURCES', () => {
  it('lists each app with its way back and the label the code gives it', () => {
    assert.deepEqual(
      entrySources({
        ENTRY_SOURCES: ' schuzky = https://schuzky.vednemesicnik.test ',
        NODE_ENV: 'production',
      }),
      [{ key: 'schuzky', label: 'Zpět do Schůzek', url: 'https://schuzky.vednemesicnik.test' }],
    )
    assert.deepEqual(entrySources({ NODE_ENV: 'production' }), [])
  })

  it('refuses an app without a label and a way back that is no address', () => {
    assert.throws(
      () => entrySources({ ENTRY_SOURCES: 'kalendar=https://kalendar.vednemesicnik.test' }),
      /ENTRY_SOURCES zná jen schuzky/,
    )
    assert.throws(() => entrySources({ ENTRY_SOURCES: 'schuzky' }), /ENTRY_SOURCES/)
    assert.throws(() => entrySources({ ENTRY_SOURCES: 'schuzky=schuzky' }), /schuzky nemá platnou/)
    assert.throws(
      () => entrySources({ ENTRY_SOURCES: 'schuzky=javascript:alert(1)' }),
      /schuzky nemá platnou/,
    )
  })

  it('takes http only outside production', () => {
    let local = 'schuzky=http://localhost:44100'
    assert.equal(entrySources({ ENTRY_SOURCES: local, NODE_ENV: 'development' }).length, 1)
    assert.throws(
      () => entrySources({ ENTRY_SOURCES: local, NODE_ENV: 'production' }),
      /schuzky nemá platnou/,
    )
  })
})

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

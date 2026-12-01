import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isProduction, isUnreleased, optionalVariable, requiredVariable } from './environment.ts'

describe('isProduction', () => {
  it('is production unless NODE_ENV names development or test', () => {
    for (let mode of ['production', '', 'staging', undefined]) {
      assert.equal(isProduction({ NODE_ENV: mode }), true, String(mode))
    }
    assert.equal(isProduction({ NODE_ENV: 'development' }), false)
    assert.equal(isProduction({ NODE_ENV: 'test' }), false)
  })
})

describe('isUnreleased', () => {
  it('shows unreleased work in development and in tests only', () => {
    assert.equal(isUnreleased({ NODE_ENV: 'development' }), true)
    assert.equal(isUnreleased({ NODE_ENV: 'test' }), true)
    for (let mode of ['production', '', 'develop', undefined]) {
      assert.equal(isUnreleased({ NODE_ENV: mode }), false, String(mode))
    }
  })
})

describe('requiredVariable', () => {
  it('gives the value, and refuses one missing or empty in Czech', () => {
    assert.equal(
      requiredVariable({ APP_ORIGIN: 'https://app.test' }, 'APP_ORIGIN'),
      'https://app.test',
    )
    for (let environment of [{}, { APP_ORIGIN: '' }]) {
      assert.throws(() => requiredVariable(environment, 'APP_ORIGIN'), {
        message: 'Chybí povinná proměnná prostředí APP_ORIGIN.',
      })
    }
  })
})

describe('optionalVariable', () => {
  it('gives the fallback for a value missing or empty', () => {
    assert.equal(optionalVariable({ PORT: '1' }, 'PORT', '2'), '1')
    assert.equal(optionalVariable({ PORT: '' }, 'PORT', '2'), '2')
    assert.equal(optionalVariable({}, 'PORT'), '')
  })
})

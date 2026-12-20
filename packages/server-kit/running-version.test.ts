import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { runningVersion } from './running-version.ts'

describe('runningVersion', () => {
  it('is a development build outside production', () => {
    assert.deepEqual(
      runningVersion({ NODE_ENV: 'development', VERSION: 'publikace-v1.1.1' }, 'publikace'),
      { kind: 'development' },
    )
  })

  it('is the release the deploy named', () => {
    assert.deepEqual(
      runningVersion(
        { COMMIT: '7a62267', NODE_ENV: 'production', VERSION: 'publikace-v1.1.1' },
        'publikace',
      ),
      { kind: 'release', tag: 'publikace-v1.1.1', version: '1.1.1' },
    )
    assert.deepEqual(
      runningVersion(
        { COMMIT: '7a62267', NODE_ENV: 'production', VERSION: 'zadosti-v1.0.0' },
        'zadosti',
      ),
      { kind: 'release', tag: 'zadosti-v1.0.0', version: '1.0.0' },
    )
  })

  it('is the commit alone when no tag of the app stands for it', () => {
    assert.deepEqual(
      runningVersion({ COMMIT: '7a62267', NODE_ENV: 'production', VERSION: '' }, 'publikace'),
      { commit: '7a62267', kind: 'commit' },
    )
    assert.deepEqual(
      runningVersion(
        { COMMIT: '7a62267', NODE_ENV: 'production', VERSION: 'publikace-v1.1.1' },
        'zadosti',
      ),
      { commit: '7a62267', kind: 'commit' },
    )
  })

  it('takes a value of another shape for missing', () => {
    assert.equal(
      runningVersion({ COMMIT: 'main', NODE_ENV: 'production', VERSION: 'v1.1.1' }, 'publikace'),
      null,
    )
  })
})

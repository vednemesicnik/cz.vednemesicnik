import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { browserTarget, floorTarget } from './browser-target.ts'

describe('browserTarget', () => {
  it('keeps the lowest version of each engine, the low end of a range', () => {
    assert.deepEqual(
      browserTarget([
        'chrome 126',
        'chrome 125',
        'firefox 126',
        'ios_saf 17.4-17.5',
        'ios_saf 18.0',
        'safari 17.5',
        'samsung 27',
      ]),
      { chrome: '125', firefox: '126', ios: '17.4', safari: '17.5', samsung: '27' },
    )
  })

  it('leaves out the mobile builds that follow the newest release', () => {
    assert.deepEqual(browserTarget(['and_chr 156', 'and_ff 159', 'android 156', 'edge 125']), {
      edge: '125',
    })
  })
})

describe('floorTarget', () => {
  it('reads .browserslistrc into a version for every engine the app promises', () => {
    let dir = mkdtempSync(join(tmpdir(), 'server-kit-floor-'))
    try {
      /* The query the apps' own `.browserslistrc` names. */
      writeFileSync(join(dir, '.browserslistrc'), 'baseline widely available with downstream\n')
      let target = floorTarget(dir)

      for (let name of ['chrome', 'edge', 'firefox', 'ios', 'safari', 'samsung'] as const) {
        assert.match(target[name] ?? '', /^\d+(\.\d+)*$/, name)
      }
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it('refuses a directory with no .browserslistrc above it', () => {
    let dir = mkdtempSync(join(tmpdir(), 'server-kit-floor-'))
    try {
      assert.throws(() => floorTarget(dir), /No \.browserslistrc/)
    } finally {
      rmSync(dir, { recursive: true })
    }
  })
})

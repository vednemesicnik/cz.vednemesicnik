import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { fillTemplate } from './template.ts'

describe('fillTemplate', () => {
  it('substitutes every occurrence', () => {
    assert.equal(fillTemplate('{a} a zas {a}', { a: 'X' }), 'X a zas X')
  })

  /* A settings field with a typo in it should show the typo, not silently swallow
     a sentence. */
  it('takes no word every object answers to for a placeholder', () => {
    assert.equal(fillTemplate('{constructor}', {}), '{constructor}')
  })

  it('leaves an unknown placeholder exactly as it was typed', () => {
    assert.equal(fillTemplate('{cislo} {neco}', { cislo: '20260009' }), '20260009 {neco}')
  })
})

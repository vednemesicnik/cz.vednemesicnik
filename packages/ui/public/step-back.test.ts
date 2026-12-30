import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isStepBack, type StepEntry } from './step-back.ts'

const PARENT = 'https://app.vednemesicnik.test/settings'

function entry(url: string, sameDocument = true): StepEntry {
  return { sameDocument, url }
}

const HERE = entry('https://app.vednemesicnik.test/settings/units')

describe('isStepBack', () => {
  it('is so right after the page the link leads to', () => {
    assert.equal(isStepBack(PARENT, [entry(PARENT), HERE], 1), true)
  })

  it('is not after another page, nor over one', () => {
    let dialog = entry(`${PARENT}/units/new`)
    assert.equal(isStepBack(PARENT, [dialog, HERE], 1), false)
    assert.equal(isStepBack(PARENT, [entry(PARENT), dialog, HERE], 2), false)
    assert.equal(isStepBack(PARENT, [entry(`${PARENT}?state=waiting`), HERE], 1), false)
  })

  it('is not on the first page, whatever follows it', () => {
    assert.equal(isStepBack(PARENT, [HERE, entry(PARENT)], 0), false)
    assert.equal(isStepBack(PARENT, [HERE], undefined), false)
  })

  it('is not when the page before stands in another document', () => {
    assert.equal(isStepBack(PARENT, [entry(PARENT, false), HERE], 1), false)
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { ISSUE_LANDINGS, offersRemember, readLanding, usualLanding } from './issue-landing.ts'

function submitted(landing?: string): FormData {
  let formData = new FormData()
  if (landing !== undefined) formData.set('landing', landing)
  return formData
}

describe('the way on after issuing', () => {
  it('is the chosen one', () => {
    for (let landing of ISSUE_LANDINGS) assert.equal(readLanding(submitted(landing)), landing)
  })

  it('is the least of them when none of ours was chosen', () => {
    assert.equal(readLanding(submitted()), 'plain')
    assert.equal(readLanding(submitted('odeslat')), 'plain')
  })

  it('is chosen in advance by how the invoice is delivered', () => {
    assert.equal(usualLanding('email'), 'send')
    assert.equal(usualLanding('print'), 'print')
  })
})

describe('remembering the delivery on the customer', () => {
  it('is offered for an e-mail the record does not say yet', () => {
    assert.equal(offersRemember('email', 'in-person'), true)
    assert.equal(offersRemember('email', 'post'), true)
    assert.equal(offersRemember('email', 'email'), false)
  })

  it('is never offered for paper, nor without a record', () => {
    assert.equal(offersRemember('print', 'in-person'), false)
    assert.equal(offersRemember('email', null), false)
  })
})

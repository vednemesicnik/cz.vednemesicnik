import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { BillingParty } from '../invoice.ts'
import type { RegisteredParty } from './registry.ts'
import { fillFromRegistry, isWellFormedIco, registryNote } from './registry.ts'

const TYPED: BillingParty = {
  city: 'Jinde',
  identificationNumber: '1010 1013',
  name: 'Napsané jméno',
  street: 'Napsaná 5',
  taxNumber: 'CZ99999999',
  zip: '000 13',
}

const FOUND: RegisteredParty = {
  city: 'Příkladov',
  name: 'Město Příklad',
  street: 'Příkladná 1',
  taxNumber: 'CZ10101013',
  zip: '999 01',
}

describe('an IČO the register can be asked about', () => {
  it('is eight digits, however it was spaced', () => {
    assert.equal(isWellFormedIco('10101013'), true)
    assert.equal(isWellFormedIco(' 1010 1013 '), true)
  })

  it('is not anything shorter, longer or lettered', () => {
    assert.equal(isWellFormedIco(''), false)
    assert.equal(isWellFormedIco('1010101'), false)
    assert.equal(isWellFormedIco('101010120'), false)
    assert.equal(isWellFormedIco('1010101a'), false)
  })
})

describe('what a found party writes', () => {
  it('takes the whole block over what was typed, and keeps the IČO that was asked about', () => {
    assert.deepEqual(fillFromRegistry(TYPED, FOUND), {
      city: 'Příkladov',
      identificationNumber: '10101013',
      name: 'Město Příklad',
      street: 'Příkladná 1',
      taxNumber: 'CZ10101013',
      zip: '999 01',
    })
  })

  it('empties a DIČ the register did not give, rather than leave the last party’s', () => {
    assert.equal(fillFromRegistry(TYPED, { ...FOUND, taxNumber: '' }).taxNumber, '')
  })
})

describe('the sentence an answer earns', () => {
  it('says the DIČ came too when the register gave one', () => {
    assert.equal(registryNote({ party: FOUND, status: 'found' }, ''), 'found')
  })

  it('says a DIČ went only when one stood in the field before', () => {
    let withoutTaxNumber = { party: { ...FOUND, taxNumber: '' }, status: 'found' } as const

    assert.equal(registryNote(withoutTaxNumber, 'CZ99999999'), 'found-tax-number-removed')
    assert.equal(registryNote(withoutTaxNumber, '  '), 'found-without-tax-number')
  })

  it('passes the two answers that write nothing through as they are', () => {
    assert.equal(registryNote({ status: 'not-found' }, 'CZ99999999'), 'not-found')
    assert.equal(registryNote({ status: 'unreachable' }, ''), 'unreachable')
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { DEFAULT_UNITS, MAX_UNITS, normaliseUnit, readUnits, unitOptions } from './units.ts'

describe('readUnits', () => {
  it('keeps the order it was given', () => {
    assert.deepEqual(readUnits(['hod', 'ks', 'výtisk']), ['hod', 'ks', 'výtisk'])
  })

  it('drops blanks and tidies whitespace', () => {
    assert.deepEqual(readUnits([' ks ', '', '   ', 'norm.  strana']), ['ks', 'norm. strana'])
  })

  it('keeps the first spelling of a unit and drops the rest', () => {
    // The first one is the spelling already printed on documents; a second entry
    // that differs only in case is how a folder of invoices ends up looking untidy.
    assert.deepEqual(readUnits(['hod', 'Hod', 'HOD']), ['hod'])
  })

  it('refuses a description dressed as a unit', () => {
    assert.deepEqual(readUnits(['ks', 'hodina práce grafika']), ['ks'])
  })

  it('stops at the cap', () => {
    let many = Array.from({ length: MAX_UNITS + 10 }, (_unused, index) => `u${index}`)
    assert.equal(readUnits(many).length, MAX_UNITS)
  })

  it('leaves the defaults untouched', () => {
    assert.deepEqual(readUnits(DEFAULT_UNITS), DEFAULT_UNITS)
  })
})

describe('normaliseUnit', () => {
  it('collapses whitespace rather than rejecting it', () => {
    assert.equal(normaliseUnit('  norm.   strana '), 'norm. strana')
  })
})

describe('unitOptions', () => {
  it('offers the list as it is when the row already fits', () => {
    assert.deepEqual(unitOptions(['ks', 'hod'], 'hod'), ['ks', 'hod'])
  })

  /*
   * The case this exists for: a line written when "výtisk" was still in the list.
   * A select submits only what it renders, so leaving it out would silently rewrite
   * an issued invoice's unit on the next save.
   */
  it('carries a unit the list no longer has', () => {
    assert.deepEqual(unitOptions(['ks', 'hod'], 'výtisk'), ['ks', 'hod', 'výtisk'])
  })

  it('adds nothing for a row with no unit yet', () => {
    assert.deepEqual(unitOptions(['ks', 'hod'], ''), ['ks', 'hod'])
  })
})

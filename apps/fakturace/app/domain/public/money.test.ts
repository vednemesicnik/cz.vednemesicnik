import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  formatAmount,
  formatAmountWithCurrency,
  formatDifference,
  formatQuantity,
  formatSigned,
  lineTotal,
  parseAmount,
  parseDecimal,
  readsAsNumber,
  roundTotal,
} from './money.ts'

/** cs-CZ groups thousands with U+00A0; spelled out so the tests stay unambiguous. */
const NO_BREAK_SPACE = ' '

describe('parseDecimal', () => {
  it('accepts both the machine and the Czech form', () => {
    assert.equal(parseDecimal('1234.50'), 1234.5)
    assert.equal(parseDecimal('1 234,50'), 1234.5)
    assert.equal(parseDecimal('1234,5'), 1234.5)
  })

  it('treats anything unparseable as zero rather than throwing', () => {
    // This runs on the live-preview path, where a half-typed number must not
    // blow up the page. Validation reports empty and non-positive separately.
    for (let value of ['', '   ', 'abc', '1,2,3']) {
      assert.equal(parseDecimal(value), 0, `expected 0 for ${JSON.stringify(value)}`)
    }
  })
})

describe('parseAmount', () => {
  it('converts crowns to hellers', () => {
    assert.equal(parseAmount('1 234,50'), 123450)
    assert.equal(parseAmount('0,01'), 1)
    assert.equal(parseAmount('5000'), 500000)
  })

  it('rounds to whole hellers, half up', () => {
    // Guards against going via a binary float: `Number('1.005') * 100` is
    // 100.49999999999999, which would round the wrong way.
    assert.equal(parseAmount('1,005'), 101)
    assert.equal(parseAmount('1,004'), 100)
    assert.equal(parseAmount('2,675'), 268)
  })

  it('handles amounts with no whole part and no fraction', () => {
    assert.equal(parseAmount(',50'), 50)
    assert.equal(parseAmount('7'), 700)
  })

  it('handles negatives', () => {
    assert.equal(parseAmount('-1 234,50'), -123450)
  })

  it('returns 0 for unparseable input', () => {
    for (let value of ['', 'abc', '1,2,3', '1.2.3']) {
      assert.equal(parseAmount(value), 0, `expected 0 for ${JSON.stringify(value)}`)
    }
  })
})

describe('readsAsNumber', () => {
  it('accepts a finished number in either form', () => {
    for (let value of ['1234.50', '1 234,50', '7', '-1 234,50', ',50']) {
      assert.ok(readsAsNumber(value), `expected ${JSON.stringify(value)} to be readable`)
    }
  })

  it('accepts input that is only half typed', () => {
    // The field marks itself invalid from this, so a number on its way in must
    // never flash red: '1,' is one keystroke short of '1,50'.
    for (let value of ['', '1,', '1.', '-', '+', ',']) {
      assert.ok(readsAsNumber(value), `expected ${JSON.stringify(value)} to be readable`)
    }
  })

  it('rejects text a number can never grow out of', () => {
    // '500 Kč' is the one people type, and today it silently means 0,00 Kč.
    for (let value of ['abc', '500 Kč', '500,-', '1,2,3', '1.2.3']) {
      assert.ok(!readsAsNumber(value), `expected ${JSON.stringify(value)} to be rejected`)
    }
  })

  it('agrees with the parsers on everything they can read', () => {
    // The point of the pair: whatever parses to a non-zero number must not be
    // flagged, or a field would go red while its own total said otherwise.
    for (let value of ['1 234,50', '0,01', '5000', '-12', ',50']) {
      assert.notEqual(parseAmount(value), 0)
      assert.ok(readsAsNumber(value), `expected ${JSON.stringify(value)} to be readable`)
    }
  })
})

describe('lineTotal', () => {
  it('multiplies quantity by unit price', () => {
    assert.equal(lineTotal(3, 15000), 45000)
  })

  it('rounds once, so lines add up to the total', () => {
    // 3 × 33,33 = 99,99 — each line rounded before summing, never after.
    let line = lineTotal(1, 3333)
    assert.equal(line * 3, 9999)
  })

  it('handles fractional quantities', () => {
    assert.equal(lineTotal(2.5, 10000), 25000)
    assert.equal(lineTotal(0.5, 3333), 1667)
  })
})

describe('formatAmount', () => {
  it('formats Czech style', () => {
    assert.equal(formatAmount(123450), `1${NO_BREAK_SPACE}234,50`)
    assert.equal(formatAmount(0), '0,00')
    assert.equal(formatAmount(1), '0,01')
    assert.equal(formatAmount(123456789), `1${NO_BREAK_SPACE}234${NO_BREAK_SPACE}567,89`)
  })

  it('always shows two decimals', () => {
    assert.equal(formatAmount(500000), `5${NO_BREAK_SPACE}000,00`)
  })

  it('formats negatives', () => {
    assert.equal(formatAmount(-50000), '-500,00')
  })

  it('appends the currency when asked', () => {
    assert.equal(formatAmountWithCurrency(123450), `1${NO_BREAK_SPACE}234,50${NO_BREAK_SPACE}Kč`)
  })
})

describe('formatSigned', () => {
  it('marks a figure below zero with U+2212, tight against it', () => {
    assert.equal(formatSigned(-4_500_000, formatAmount), `\u221245${NO_BREAK_SPACE}000,00`)
  })

  it('leaves a figure at or above zero as the format writes it', () => {
    assert.equal(formatSigned(4_500_000, formatAmount), formatAmount(4_500_000))
    assert.equal(formatSigned(0, formatAmount), '0,00')
  })

  it('never writes the hyphen Intl uses for cs-CZ', () => {
    assert.ok(!formatSigned(-100, formatAmountWithCurrency).includes('-'))
  })
})

describe('formatDifference', () => {
  it('says which way it went in both directions', () => {
    assert.equal(formatDifference(60_000, formatAmount), '+600,00')
    assert.equal(formatDifference(-44, formatAmount), '\u22120,44')
  })

  it('carries no mark for a difference of nothing', () => {
    assert.equal(formatDifference(0, formatAmount), '0,00')
  })
})

describe('formatQuantity', () => {
  it('drops decimals for whole quantities', () => {
    assert.equal(formatQuantity(2), '2')
    assert.equal(formatQuantity(1), '1')
  })

  it('keeps fractions', () => {
    assert.equal(formatQuantity(1.5), '1,5')
    assert.equal(formatQuantity(0.25), '0,25')
  })
})

describe('rounding the amount due', () => {
  /* Whole crowns is the common one — cash has had no smaller coin since 2008. */
  it('rounds to whole crowns, to the nearest', () => {
    assert.equal(roundTotal(839960, 'crowns'), 840000)
    assert.equal(roundTotal(839940, 'crowns'), 839900)
  })

  it('rounds to ten hellers', () => {
    assert.equal(roundTotal(839944, 'tenths'), 839940)
    assert.equal(roundTotal(839946, 'tenths'), 839950)
  })

  it('leaves the sum alone when nothing rounds', () => {
    assert.equal(roundTotal(839944, 'none'), 839944)
  })

  /* Half a crown goes up, which is what "matematické zaokrouhlení" means on an invoice. */
  it('takes a half upwards', () => {
    assert.equal(roundTotal(839950, 'crowns'), 840000)
  })

  it('leaves an amount that is already whole exactly where it is', () => {
    assert.equal(roundTotal(840000, 'crowns'), 840000)
    assert.equal(roundTotal(0, 'crowns'), 0)
  })
})

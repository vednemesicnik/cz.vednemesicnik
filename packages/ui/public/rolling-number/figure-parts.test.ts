import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { type Figure, figureParts } from './figure-parts.ts'

const CROWNS: Intl.NumberFormatOptions = {
  currency: 'CZK',
  maximumFractionDigits: 0,
  style: 'currency',
}

/** The parts as drawn, the hidden ones in brackets. */
function drawn({ leading, parts, trailing }: Figure): string {
  let digits = parts.map((part) => {
    if (part.kind === 'decimal') return part.text
    let text = part.kind === 'digit' ? String(part.digit) : part.text
    return part.isHidden ? `[${text}]` : text
  })
  return [leading, ...digits, trailing].join('')
}

describe('figureParts', () => {
  it('writes the number as its locale does, after hidden zeros', () => {
    let czech = figureParts(1289, 'cs-CZ', CROWNS, 5)
    assert.equal(czech.text, '1 289 Kč')
    assert.equal(drawn(czech), '[0]1 289 Kč')
    assert.equal(drawn(figureParts(1289, 'en-US', undefined, 5)), '[0]1,289')
    assert.equal(drawn(figureParts(123456, 'en-IN', undefined, 5)), '1,23,456')
  })

  it('hides the separator with the digit before it', () => {
    assert.equal(drawn(figureParts(999, 'en-US', undefined, 4)), '[0][,]999')
    assert.equal(drawn(figureParts(1000, 'en-US', undefined, 4)), '1,000')
  })

  it('keeps the units when the number is zero', () => {
    assert.equal(drawn(figureParts(0, 'en-US', undefined, 2)), '[0]0')
  })

  it('leaves four digits ungrouped where the locale groups only from five', () => {
    assert.equal(drawn(figureParts(1234, 'es', undefined, 5)), '[0]1[.]234')
    assert.equal(drawn(figureParts(12345, 'es', undefined, 5)), '12.345')
  })

  it('keys a digit by its place, decimal ones below zero', () => {
    let keys = (value: number) =>
      figureParts(value, 'en-US', { minimumFractionDigits: 1 }, 1).parts.map((part) => part.key)
    assert.deepEqual(keys(5), ['digit:0', 'decimal', 'digit:-1'])
    assert.deepEqual(keys(15), ['digit:1', 'digit:0', 'decimal', 'digit:-1'])
  })

  it('keeps the sign of a negative number', () => {
    assert.equal(drawn(figureParts(-12, 'en-US', undefined, 3)), '-[0]12')
  })

  it('reads the number without its hidden zeros, before and after the decimal point', () => {
    let { fraction, leading, trailing, whole } = figureParts(
      -1234.5,
      'cs-CZ',
      { currency: 'EUR', style: 'currency' },
      7,
    )
    assert.deepEqual([leading, whole, fraction, trailing], ['-', '1\u00a0234', ',50', '\u00a0€'])
  })

  it('draws what is no number as text alone', () => {
    let figure = figureParts(Number.NaN, 'en-US', undefined, 3)
    assert.deepEqual(figure.parts, [])
    assert.equal(drawn(figure), 'NaN')
  })
})

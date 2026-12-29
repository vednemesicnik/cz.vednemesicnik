import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { buildShortPaymentDescriptor } from './spayd.ts'

const IBAN = 'CZ6508000000000123456789'

describe('buildShortPaymentDescriptor', () => {
  /* The worked example from the Apps Script build-spayd.gs docstring. */
  it('reproduces the reference string', () => {
    let result = buildShortPaymentDescriptor({
      amount: 500000,
      dueDate: Temporal.PlainDate.from('2026-08-10'),
      iban: IBAN,
      message: 'FAKTURA 20260001',
      variableSymbol: '20260001',
    })

    assert.equal(
      result,
      `SPD*1.0*ACC:${IBAN}*AM:5000.00*CC:CZK*X-VS:20260001*DT:20260810*MSG:FAKTURA 20260001`,
    )
  })

  it('emits the amount with two decimals', () => {
    let build = (amount: number) => buildShortPaymentDescriptor({ amount, iban: IBAN })

    assert.match(build(123450), /\*AM:1234\.50\*/)
    assert.match(build(100), /\*AM:1\.00\*/)
    assert.match(build(1), /\*AM:0\.01\*/)
  })

  it('omits optional fields that were not supplied', () => {
    let result = buildShortPaymentDescriptor({ amount: 100000, iban: IBAN })

    assert.equal(result, `SPD*1.0*ACC:${IBAN}*AM:1000.00*CC:CZK`)
  })

  it('strips whitespace from the IBAN', () => {
    let result = buildShortPaymentDescriptor({
      amount: 100000,
      iban: 'CZ65 0800 0000 0001 2345 6789',
    })

    assert.match(result, new RegExp(`ACC:${IBAN}\\*`))
  })

  describe('character handling', () => {
    it('removes diacritics and uppercases', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        recipientName: 'Vedneměsíčník, z. s.',
      })

      // The comma is gone: it is outside the character set SPAYD and the QR
      // alphanumeric mode share, so it becomes a space like any other stray
      // character. Only " $%+-./:" survive alongside digits and A–Z.
      assert.match(result, /\*RN:VEDNEMESICNIK Z\. S\.$/)
    })

    it('never emits the field separator', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        message: 'a*b*c',
      })

      assert.match(result, /\*MSG:A B C$/)
    })

    it('collapses runs of whitespace', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        message: '  faktura   20260001  ',
      })

      assert.match(result, /\*MSG:FAKTURA 20260001$/)
    })
  })

  describe('variable symbol', () => {
    it('keeps digits only', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        variableSymbol: 'VS-2026/0001',
      })

      assert.match(result, /\*X-VS:20260001$/)
    })

    it('truncates to ten digits, the bank maximum', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        variableSymbol: '123456789012345',
      })

      assert.match(result, /\*X-VS:1234567890$/)
    })

    it('is omitted when nothing survives the digit filter', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        variableSymbol: 'abc',
      })

      assert.doesNotMatch(result, /X-VS/)
    })
  })

  describe('length limits', () => {
    it('truncates the message to 60 characters', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        message: 'A'.repeat(80),
      })

      assert.match(result, /\*MSG:(A{60})$/)
    })

    it('truncates the recipient name to 35 characters', () => {
      let result = buildShortPaymentDescriptor({
        amount: 100000,
        iban: IBAN,
        recipientName: 'B'.repeat(50),
      })

      assert.match(result, /\*RN:(B{35})$/)
    })
  })

  describe('refusals', () => {
    /* A QR code that silently pays nobody is worse than no QR code at all. */
    it('refuses an empty IBAN', () => {
      assert.throws(() => buildShortPaymentDescriptor({ amount: 100000, iban: '' }), /bez IBANu/)
    })

    it('refuses a non-positive amount', () => {
      assert.throws(() => buildShortPaymentDescriptor({ amount: 0, iban: IBAN }), /částku/)
      assert.throws(() => buildShortPaymentDescriptor({ amount: -1, iban: IBAN }), /částku/)
    })
  })
})

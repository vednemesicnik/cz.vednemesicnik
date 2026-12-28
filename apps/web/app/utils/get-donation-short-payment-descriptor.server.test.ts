import { describe, expect, test } from 'vitest'

import { DONATION_PAYMENT } from '~/data/donation-payment'

import { getDonationShortPaymentDescriptor } from './get-donation-short-payment-descriptor.server'

const describeRequest = (query: string) =>
  getDonationShortPaymentDescriptor(
    new Request(`http://localhost/resources/donation-qr-code${query}`),
  )

const refusal = (query: string) => {
  try {
    describeRequest(query)
  } catch (thrown) {
    return thrown
  }
}

describe('getDonationShortPaymentDescriptor', () => {
  test("carries the amount to the association's account", () => {
    const descriptor = describeRequest('?amount=300')

    expect(descriptor).toContain(
      `ACC:${DONATION_PAYMENT.iban}+${DONATION_PAYMENT.bic}*`,
    )
    expect(descriptor).toContain('*AM:300.00*')
    expect(descriptor).toContain(`*X-VS:${DONATION_PAYMENT.variableSymbol}`)
  })

  test.each(['', '?amount=', '?amount=abc', '?amount=0.001', '?amount=1e21'])(
    'answers 400 to %j',
    (query) => {
      expect(refusal(query)).toMatchObject({ status: 400 })
    },
  )
})

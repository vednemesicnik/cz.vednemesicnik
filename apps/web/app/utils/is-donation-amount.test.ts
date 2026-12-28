import { describe, expect, test } from 'vitest'

import { isDonationAmount } from './is-donation-amount'

describe('isDonationAmount', () => {
  test.each([1, 1.5, 300, 9_999_999])('takes %s', (amount) => {
    expect(isDonationAmount(amount)).toBe(true)
  })

  test.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    -300,
    0,
    0.001,
    10_000_000,
    1e21,
  ])('refuses %s', (amount) => {
    expect(isDonationAmount(amount)).toBe(false)
  })
})

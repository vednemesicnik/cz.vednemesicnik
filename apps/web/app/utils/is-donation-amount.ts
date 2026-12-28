import { DONATION_AMOUNT_LIMITS } from '~/config/donation-amount-config'

/**
 * Whether a QR payment can carry the amount.
 *
 * @param amount - The gift in Kč
 */
export const isDonationAmount = (amount: number) =>
  amount >= DONATION_AMOUNT_LIMITS.min && amount <= DONATION_AMOUNT_LIMITS.max

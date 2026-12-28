/**
 * The gifts a QR payment takes, in Kč. The Short Payment Descriptor holds ten
 * characters of an amount, so a longer one makes a code the bank refuses.
 */
export const DONATION_AMOUNT_LIMITS = {
  max: 9_999_999,
  min: 1,
} as const

/** The longest number kept as it was typed: 15 digits with a prefix and room for the spaces. */
export const PHONE_MAX_LENGTH = 40

/* What people write between the digits of a number. */
const SEPARATORS = /[\s()./\-\u2010-\u2013]/g

/* Nine digits are a Czech number; one with an international prefix has 8 to 15 (E.164). */
const LOCAL = /^\d{9}$/
const INTERNATIONAL = /^(?:\+|00)[1-9]\d{7,14}$/

/**
 * Whether what somebody typed is a number that can be dialled from here: nine digits, or an
 * international prefix and the number. Spaces, dashes, dots, slashes and brackets may stand
 * anywhere in it.
 */
export function isPhoneNumber(typed: string): boolean {
  if (typed.length > PHONE_MAX_LENGTH) return false
  let number = typed.replace(SEPARATORS, '')
  return LOCAL.test(number) || INTERNATIONAL.test(number)
}

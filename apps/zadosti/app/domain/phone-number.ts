/** The longest number kept as it was typed: 15 digits with a prefix and room for the spaces. */
export const PHONE_MAX_LENGTH = 40

/* What people write between the digits of a number. */
const SEPARATORS = /[\s()./\-\u2010-\u2013]/g

/* Dialled within the country only. */
const TRUNK_ZERO = /\(0\)/

/* Nine digits are a Czech number, after +420 as without it; another country's has 8 to 15 with its
   country code (E.164). */
const LOCAL = /^\d{9}$/
const INTERNATIONAL = /^(?:\+|00)(?:420\d{9}|(?!420)[1-9]\d{7,14})$/

/**
 * A number `isPhoneNumber` takes, as another app dials it: `+420604123456`. Nine digits get the
 * Czech country code, and the trunk zero people write in brackets (`+44 (0)20 …`) goes.
 */
export function dialledNumber(typed: string): string {
  let number = typed.replace(TRUNK_ZERO, '').replace(SEPARATORS, '')
  if (LOCAL.test(number)) return `+420${number}`
  return number.startsWith('00') ? `+${number.slice(2)}` : number
}

/**
 * Whether what somebody typed has the shape of a phone number: nine digits, or an international
 * prefix and the number. Spaces, dashes, dots, slashes and brackets may stand
 * anywhere in it.
 */
export function isPhoneNumber(typed: string): boolean {
  if (typed.length > PHONE_MAX_LENGTH) return false
  let number = typed.replace(SEPARATORS, '')
  return LOCAL.test(number) || INTERNATIONAL.test(number)
}

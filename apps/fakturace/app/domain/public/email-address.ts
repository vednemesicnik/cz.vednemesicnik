/**
 * Whether a string reads as an e-mail address: something, `@`, a domain with a dot in it.
 *
 * Loose on purpose. It catches the typo before an invoice leaves — a missing `@`, a missing
 * domain, a space — and nothing more, because the check that counts is delivery, and a bounce
 * comes back to the doklad. A stricter pattern starts refusing addresses that work: a `+` in the
 * local part, an internationalised domain, a new top-level domain.
 *
 * Not a security boundary either. No whitespace is allowed anywhere, so no line break can carry a
 * second header into the message, and no part of the pattern can match the `@` or the dot it
 * stops at, so it runs in linear time on any input.
 *
 * One pattern for every form that takes an address, so the invoice, the customer card and
 * Nastavení cannot disagree about the same one. `remix/data-schema`'s `email()` is nearly the
 * same pattern; this one also refuses a dot straight after the `@`.
 */
const EMAIL_PATTERN = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/

export function isEmailLike(value: string): boolean {
  return EMAIL_PATTERN.test(value)
}

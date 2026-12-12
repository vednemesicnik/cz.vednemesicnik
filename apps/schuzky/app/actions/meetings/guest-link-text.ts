import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The address on the choice card (`10c`), as the copywriter worded it (thread rkfghral). The
   app checks the shape alone, so the sentence says nothing about whether the address exists. */
export const LINK_EMAIL_MESSAGES = {
  invalid: tied`Opravte tvar e-mailové adresy.`,
  missing: tied`Napište e-mailovou adresu.`,
}

/** `1 minutu`, `3 minuty`, `5 minut`: the wait as `10c`'s limit sentence counts it. */
export function minutesText(minutes: number): string {
  if (minutes === 1) return '1 minutu'
  return `${minutes} ${minutes >= 2 && minutes <= 4 ? 'minuty' : 'minut'}`
}

/** The drawn limit sentence (`10c`), the same for an invited address and a stranger's. */
export function linkLimitMessage(minutes: number): string {
  return tied`Zkuste si odkaz poslat za ${minutesText(minutes)} — limit odesílání byl vyčerpán.`
}

/**
 * The limit per client (copy rkfghral): the wait, and why another address waits as long. The
 * same for every address.
 */
export function linkClientLimitMessage(minutes: number): string {
  return tied`Zkuste si odkaz poslat za ${minutesText(minutes)}. Z tohoto připojení už přišlo příliš mnoho žádostí.`
}

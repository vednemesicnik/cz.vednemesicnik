import { tied } from '@vednemesicnik/ui/public/typography.ts'

/*
 * What the organiser reads of the app's own e-mails to guests outside the domain about a confirmed
 * meeting (`14al`): each stands after the sentence about Google's, which go to everybody.
 */

/** In the dialogs that confirm, move or cancel, where a guest is invited. */
export function guestsToldText(guests: number): string {
  return guests === 1
    ? tied`Hostovi pošlou e-mail i Schůzky.`
    : tied`Hostům pošlou e-mail i Schůzky.`
}

/** Over the button of _Upravit schůzku_: of the texts only a new place is told. */
export function guestsToldOfPlaceText(guests: number): string {
  return guests === 1
    ? tied`Schůzky pošlou hostovi e-mail jen při změně místa.`
    : tied`Schůzky pošlou hostům e-mail jen při změně místa.`
}

/** In a toast's second line: how many of the e-mails left, at least one. */
export function guestsSentText(sent: number): string {
  return sent === 1
    ? tied`Schůzky odeslaly e-mail 1 hostovi.`
    : tied`Schůzky odeslaly e-mail ${sent} hostům.`
}

/** A toast's second line: who tells people what was just done. Nothing where nobody does. */
export function toldDetail(byCalendar: string | null, sent: number): string | undefined {
  let byApp = sent === 0 ? null : guestsSentText(sent)
  return [byCalendar, byApp].filter((sentence) => sentence !== null).join(' ') || undefined
}

/*
 * The calendars shared with `schuzky.app@`, which Settings picks the association's from
 * (`architecture.md` § The association's calendar). The app only ever talks to this interface:
 * `createGoogleCalendars()` stands behind it, and the suite and the fake app hand in
 * `createFakeCalendars()`.
 */

/**
 * A calendar of no member's, as the account's list in Google Calendar has it: one of nobody in
 * particular, or the own calendar of the app's mailbox.
 */
export type SharedCalendar = {
  /** Whether the app may make changes to its events. */
  canWrite: boolean
  description: string | null
  /** Whether an event in it may have a Google Meet link. */
  hasMeet: boolean
  id: string
  name: string
}

export type SharedCalendars =
  | { calendars: SharedCalendar[]; status: 'ok' }
  /** `no-account`: the app has no connected account to ask with. */
  | { status: 'no-account' | 'unavailable' }

/**
 * Every calendar the account sees, in Google's order, also those it may only read. One shared with
 * the account is not among them until the account accepts it through the link in Google's e-mail.
 */
export type ListCalendars = () => Promise<SharedCalendars>

/*
 * The line the app's e-mails leave by, as Schůzky asks it. The app hands over data, never HTML:
 * the meeting notice script renders every e-mail from it and sends it from `schuzky@`
 * (`architecture.md` § E-mail). The suite and the fake app hand in `createFakeNotices()`;
 * production answers `noticesUnavailable` until the real line arrives (#1302).
 */

/** A meeting as an invitation carries it. Dates and times are the Prague wall clock. */
export type NoticeMeeting = {
  /** The last day of voting, `2026-11-27`. */
  deadline: string
  description: string
  durationMinutes: number
  hasMeet: boolean
  key: string
  place: string
  /** The proposed starts, `2026-12-01T18:00`, in the order of the meeting. */
  slots: string[]
  timeZone: 'Europe/Prague'
  title: string
}

/** One invitation to vote, for one invitee. */
export type Invitation = {
  /**
   * The same for every attempt at the same e-mail, `{key}:invitation:{invitee}`, so a line that
   * retries never delivers it twice.
   */
  idempotencyKey: string
  /** A guest has no account: the link is their only way in. */
  isGuest: boolean
  kind: 'invitation'
  /** The meeting's page, or a guest's personal link to it. */
  link: string
  meeting: NoticeMeeting
  /** Who invites: the name the e-mail is signed with, and the address replies go to. */
  organiser: { email: string; name: string }
  to: string
}

export type SendResult = { ok: true } | { ok: false; reason: 'refused' | 'unavailable' }

/** Sends one e-mail. Never throws: a failure is an answer of its own. */
export type SendNotice = (notice: Invitation) => Promise<SendResult>

/** The line while the app has none: nothing leaves. */
export const noticesUnavailable: SendNotice = async () => ({ ok: false, reason: 'unavailable' })

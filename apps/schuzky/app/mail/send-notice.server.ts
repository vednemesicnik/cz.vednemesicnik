import type { ArrangementChange } from '../domain/guest-news.ts'

/*
 * The line the app's e-mails leave by, as Schůzky asks it: each e-mail as data, which the line
 * renders and hands to the mail service of `schuzky@` (`architecture.md` § E-mail). The app's is
 * `createNoticeLine()`; the suite and the fake app hand in `createFakeNotices()`.
 */

/**
 * A meeting as an e-mail carries it: the title is all an e-mail says of its texts. Dates and times
 * are the Prague wall clock.
 */
export type NoticeMeeting = {
  /** The last day of voting, `2026-11-27`. */
  deadline: string
  durationMinutes: number
  key: string
  /** The proposed starts still to come, `2026-12-01T18:00`, in the order of the meeting. */
  slots: string[]
  title: string
}

/** One invitation to vote, for one invitee. */
export type Invitation = {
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

/**
 * A guest's new personal link, after _Poslat odkaz znovu_ (`10c`): the old one no longer holds.
 * It counts against the organiser's e-mails of the day like an invitation.
 */
export type LinkAgain = {
  idempotencyKey: string
  isGuest: true
  kind: 'link-again'
  /** The guest's new personal link. */
  link: string
  meeting: NoticeMeeting
  /** Who invited them, as the invitation named them. */
  organiser: { email: string; name: string }
  to: string
}

/**
 * The link that confirms a vote sent through the open link's form (`17f`), to the address the
 * visitor typed. It carries nothing the visitor typed, not even the name: its only variable text
 * is what the organiser wrote (the meeting) and the organiser's name, and the link. It counts
 * against the meeting's own budget of the open link, never the organiser's e-mails of the day.
 */
export type VoteConfirmation = {
  idempotencyKey: string
  kind: 'vote-confirmation'
  /** A personal link, `/m/{key}/i/{token}`, whose first opening records the vote. */
  link: string
  meeting: NoticeMeeting
  /** Who organises the meeting, as an invitation names them. */
  organiser: { email: string; name: string }
  to: string
}

/**
 * A reminder to vote to an invitee who has not voted: after the organiser's _Připomenout_
 * (`14a`), or from the job _Připomínky_ the day before voting ends. A guest's carries a new personal link beside the invitation's, which keeps holding. It
 * counts against the organiser's e-mails of the day like an invitation.
 */
export type Reminder = {
  idempotencyKey: string
  isGuest: boolean
  kind: 'reminder'
  /** The meeting's page, or a guest's new personal link to it. */
  link: string
  meeting: NoticeMeeting
  /** Who reminds: the name the e-mail is signed with, and the address replies go to. */
  organiser: { email: string; name: string }
  to: string
}

/**
 * The proposed dates changed (`14h`): one for each save, to everybody who had voted but the
 * organiser. It is the only place a removed date's vote is still told. It counts against the
 * organiser's e-mails of the day like an invitation.
 */
export type DatesChanged = {
  /** The starts the save added, in the order of the meeting. */
  added: string[]
  idempotencyKey: string
  isGuest: boolean
  /** Whether the reader still has a vote at one of the dates that stayed. */
  keepsVote: boolean
  kind: 'dates-changed'
  /** The meeting's page, or a guest's new personal link to it. */
  link: string
  /** The meeting as it was saved. */
  meeting: NoticeMeeting
  /** Who organises the meeting, as an invitation names them. */
  organiser: { email: string; name: string }
  /** The starts the save removed, with how the reader had voted there; `null` for no vote. */
  removed: { start: string; vote: 'maybe' | 'no' | 'yes' | null }[]
  to: string
}

/**
 * The organiser cancelled the meeting (`14u`): to everybody invited but them, whether they voted or
 * not, or only to the guests when Google deleted its event and told everybody. It counts against
 * the organiser's e-mails of the day, and leaves even when none is left.
 */
export type Cancellation = {
  /**
   * What falls through: the date the meeting had, or every proposed date still to come, each with
   * its own end, since an event moved in the calendar may last longer or shorter than the meeting
   * was to. Empty once every date has begun.
   */
  dates: { end: string; start: string }[]
  idempotencyKey: string
  isGuest: boolean
  /** Google deleted the meeting's event, and may write to the reader too. */
  isToldByCalendar: boolean
  kind: 'cancellation'
  /** The meeting's page, or a guest's new personal link to it, which holds 14 days. */
  link: string
  meeting: NoticeMeeting
  /** Who cancels: the name the e-mail is signed with, and the address replies go to. */
  organiser: { email: string; name: string }
  to: string
}

/** When and where a confirmed meeting is; `place` is as typed, empty for none. */
export type NoticeArrangement = { end: string; hasMeet: boolean; place: string; start: string }

/**
 * What every e-mail to a guest outside the domain about a confirmed meeting carries. People on the
 * domain have only Google's. Each counts against the organiser's e-mails of the day, and leaves
 * even when none is left, since the reader would otherwise come at a wrong time.
 */
type GuestNotice = {
  idempotencyKey: string
  isGuest: true
  /** The guest's new personal link, beside the ones they have. */
  link: string
  meeting: NoticeMeeting
  /** Who organises the meeting, as an invitation names them. */
  organiser: { email: string; name: string }
  to: string
}

/** The meeting has a confirmed date, the first the guest hears of (`14ah`). */
export type DateConfirmed = GuestNotice & { kind: 'date-confirmed'; now: NoticeArrangement }

/** The date or the place is another than the guest heard last (`14ai`). */
export type MeetingChanged = GuestNotice & {
  before: { end: string; place: string; start: string }
  change: ArrangementChange
  kind: 'meeting-changed'
  now: NoticeArrangement
}

/** The event was deleted in the calendar, so the confirmed date holds no more (`14aj`). */
export type DateDropped = GuestNotice & {
  date: { end: string; start: string }
  kind: 'date-dropped'
}

/**
 * Voting ended and no date is chosen: the job _Připomínky_ asks the organiser to choose one, on
 * the first morning and every 2 days while a proposed date is still to come. `to` is the
 * organiser, so the e-mail names no organiser to answer.
 */
export type PickDate = {
  /** The proposed dates still to come, in the order of the meeting. */
  dates: { end: string; start: string }[]
  idempotencyKey: string
  kind: 'pick-date'
  /** The meeting's page, where the organiser chooses the date. */
  link: string
  meeting: NoticeMeeting
  to: string
}

/**
 * The app cancels the meeting the next night, since no date was confirmed in the 14 days after
 * the last proposed one: the job _Připomínky_ warns the organiser, `to`, once. Nobody else is told, nor
 * when it is cancelled.
 */
export type CancellationWarning = {
  /** The day in whose night the meeting is cancelled, `2026-12-16`. */
  cancelsOn: string
  idempotencyKey: string
  kind: 'cancellation-warning'
  /** The meeting's page. */
  link: string
  meeting: NoticeMeeting
  to: string
}

/** Every e-mail the app hands the line, each under the key its notice was written with. */
export type Notice =
  | Cancellation
  | CancellationWarning
  | DateConfirmed
  | DateDropped
  | DatesChanged
  | Invitation
  | LinkAgain
  | MeetingChanged
  | PickDate
  | Reminder
  | VoteConfirmation

export type SendResult = { ok: true } | { ok: false; reason: 'refused' | 'unavailable' }

/** Sends one e-mail. Never throws: a failure is an answer of its own. */
export type SendNotice = (notice: Notice) => Promise<SendResult>

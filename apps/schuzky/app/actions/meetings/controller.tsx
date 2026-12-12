import { createHmac, randomBytes } from 'node:crypto'
import { Auth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import { isPersonsSend, signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import type { Calendar } from '../../calendar/calendar.server.ts'
import { type ConfirmResult, createDateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { CalendarEventStore } from '../../data/calendar-events.server.ts'
import { canOrganise } from '../../auth/organiser.server.ts'
import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { Limit, LimitStore } from '../../data/limits.server.ts'
import type {
  EditResult,
  Meeting,
  MeetingInvitee,
  MeetingStore,
  NewInvitee,
  PendingEmail,
  VoteValue,
} from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { ChangeResult, OpenLinkStore } from '../../data/open-links.server.ts'
import {
  CONFIRMATION_CLIENT_LIMIT,
  type PendingVoteStore,
  type SubmitResult,
} from '../../data/pending-votes.server.ts'
import type { UserStore } from '../../data/users.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import {
  type EditFormErrors,
  type EditFormValues,
  editableOf,
  hasRewrittenDate,
  readEditForm,
  redrawnForm,
  storedForm,
  unsavedTexts,
} from '../../domain/meeting-edit.ts'
import {
  checkAsked,
  checkExtension,
  checkMeetingForm,
  FIELDS,
  type InviteeValues,
  lastExtensionDay,
  type MeetingFormErrors,
  type MeetingFormValues,
  MESSAGES,
  readInvitees,
  votingTomorrow,
  withTypedAsChips,
} from '../../domain/meeting-form.ts'
import { invitationsText } from '../../domain/public/counts.ts'
import {
  type InvitedPerson,
  isAddressShaped,
  MAX_INVITEES,
  MAX_SUGGESTED_PEOPLE,
  type MembersAnswer,
  MIN_QUERY,
  normalizeAddress,
  type SuggestionsAnswer,
  tooManyText,
} from '../../domain/public/invitees.ts'
import { cancelledDates } from '../../domain/cancellation.ts'
import { canCancel, canConfirm } from '../../domain/meeting-state.ts'
import { votingEndOf } from '../../domain/shared-link-end.ts'
import {
  now,
  parseStamp,
  pragueDate,
  pragueInstant,
  shortDay,
  stamp,
  untilDay,
  wallTime,
} from '../../domain/time.ts'
import {
  meetingStatusFor,
  overviewFor,
  readBallot,
  slotsWithoutVote,
  visitorStatusFor,
  withoutVote,
} from '../../domain/votes.ts'
import { type Environment, sessionSecrets } from '../../environment.server.ts'
import type {
  LinkAgain,
  Notice,
  NoticeMeeting,
  SendNotice,
  VoteConfirmation,
} from '../../mail/send-notice.server.ts'
import { guestLink, meetingLink, sharedLink } from '../../meetings/links.ts'
import {
  hasSignInExpired,
  requireUser,
  type SignedInUser,
  signInRedirect,
} from '../../middleware/auth.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import { flashToast, type PageToast, takeToast } from '../../ui/toast.server.ts'
import { domainRefusal } from '../sign-in-page.tsx'
import {
  ConfirmationSentPage,
  type EndedLink,
  GuestChoicePage,
  LinkEndedPage,
  LinkSentPage,
  type SharedLinkEnd,
  SharedLinkEndedPage,
  sharedEndSentence,
} from './guest-card-page.tsx'
import { type EditCallout, EditMeetingPage } from './edit-meeting-page.tsx'
import type { CancelQuestion } from './cancel-dialog.tsx'
import { CANCEL_TEXT, cancellationsSentText, cancellingWaitsText } from './cancel-text.ts'
import {
  ALREADY_CANCELLED_MESSAGE,
  ALREADY_CONFIRMED_MESSAGE,
  changesCapText,
  changesSentText,
  CONFIRMED_MEANWHILE_MESSAGE,
  confirmingText,
  EDIT_TEXT,
  locksChangedText,
  VOTING_ENDED_MESSAGE,
  VOTING_OVER_MESSAGE,
  votingOverText,
} from './edit-text.ts'
import {
  INVITE_TEXT,
  inviteCapText,
  inviteSpentText,
  invitingWaitsText,
  onlyEmptyGroupsText,
  partlyInvitedMessage,
  partlySentMessage,
  REMIND_UNREACHED,
  sentMessage,
  skippedText,
} from './invitation-text.ts'
import { type InviteCallout, InvitePage } from './invite-page.tsx'
import {
  MeetingPage,
  type MeetingQuestion,
  type OrganiserParts,
  type OwnBallot,
  type Viewer,
  type VisitorForm,
} from './meeting-page.tsx'
import { type FormCallout, emptyMeetingForm, NewMeetingPage } from './new-meeting-page.tsx'
import { type ConfirmQuestion, MEET_FIELD } from './confirm-dialog.tsx'
import {
  partlyRemindedMessage,
  REMIND_MESSAGES,
  remindedAtSentence,
  remindedMessage,
  reminderBlock,
  reminderCapSentence,
} from './reminder-text.ts'
import { NotInvitedPage } from './not-invited-page.tsx'
import { REPLACING_FIELD } from './open-link-dialog.tsx'
import { createInviteeResolver, type ListedGroups } from './resolve-invitees.server.ts'
import type { UnreachedAbout } from './unreached-text.ts'
import { UnsavedEditPage } from './unsaved-edit-page.tsx'

export type MeetingsDependencies = {
  /** The association's calendar, where a confirmed date becomes an event (`14c`). */
  calendar: Calendar
  calendarEvents: CalendarEventStore
  directory: Directory
  /** Without the `@`. */
  domain: string
  /** Which client a request comes from, for the limit per IP address. */
  environment: Environment
  guestCookie: GuestCookie
  guestLinks: GuestLinkStore
  invitableGroups: InvitableGroupStore
  limits: LimitStore
  meetings: MeetingStore
  notices: NoticeStore
  openLinks: OpenLinkStore
  pendingVotes: PendingVoteStore
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
  users: UserStore
}

/* The words of `12a`, and where the canvas draws none, the copywriter's (thread `pstomi96`). */
export const MEETING_CAP_MESSAGE = tied`Další schůzku můžete založit zítra. Dnes jste už založili 10 schůzek.`

/* `14k`'s sentences around a confirmation (copy thread `qid6ne56`). */
export const CONFIRM_MESSAGES = {
  allBegun: tied`Všechny navržené termíny už začaly. Žádný už nelze potvrdit.`,
  already: tied`Schůzka je už potvrzená. Zkontrolujte termín pod názvem schůzky.`,
  begun: tied`Vyberte jiný termín. Vybraný termín už začal.`,
  confirmed: tied`Termín je potvrzený.`,
  inFlight: tied`Počkejte prosím na odpověď Kalendáře Google. Potvrzení už probíhá. Pokud se termín do minuty nepotvrdí, zkuste to znovu.`,
  lost: tied`Zkuste termín potvrdit znovu za minutu. Zatím není jasné, jestli událost vznikla a pozvánky odešly. Pokud událost vznikla, platí původní termín, i když vyberete jiný. Druhá událost nevznikne.`,
  notOpen: tied`Termín už nelze potvrdit.`,
  removed: tied`Vyberte jiný termín. Vybraný termín byl mezitím odebrán.`,
  refused: tied`Zkuste termín potvrdit znovu. Událost nevznikla a žádná pozvánka neodešla.`,
  unavailable: tied`Obraťte se na správce Schůzek. Do kalendáře spolku teď nelze zapisovat.`,
}

export function noticeCapMessage(remaining: number): string {
  return remaining === 0
    ? tied`Schůzku založte zítra. Dnes už za vás aplikace odeslala 300 e-mailů.`
    : tied`Pozvěte méně lidí nebo schůzku založte zítra. Dnes můžete poslat ještě ${invitationsText(remaining)}.`
}

export const GROUPS_UNAVAILABLE_MESSAGE = tied`Zkuste schůzku založit později nebo místo skupiny zadejte e-mailové adresy jednotlivých lidí. Adresář spolku teď není dostupný.`

export function groupRefusedMessage(email: string): string {
  return tied`Odeberte z pozvaných skupinu „${email}“. Tuto skupinu nelze pozvat.`
}

/** The toast after the first vote is sent (`13d`). */
export function votedMessage(deadline: Temporal.PlainDate): string {
  return tied`Hlas je odeslaný. Změnit ho můžete do ${untilDay(deadline)}.`
}

/** The toast after a sent vote is changed, as _Uložit změnu_ said (copy `jsp4qdwn`). */
export function changedMessage(deadline: Temporal.PlainDate): string {
  return tied`Změna je uložená. Hlas můžete změnit do ${untilDay(deadline)}.`
}

/* The guest's name, at most this many characters as a person counts them (code points). */
export const MAX_GUEST_NAME = 100

/* The guest's name under its field (`13b`), as the copywriter worded it (thread rkfghral). */
export const GUEST_NAME_MESSAGES = {
  long: tied`Zkraťte jméno na nejvýš ${MAX_GUEST_NAME} znaků.`,
  missing: tied`Napište jméno.`,
}

/* The address on the choice card (`10c`), as the copywriter worded it (thread rkfghral). The
   app checks the shape alone, so the sentence says nothing about whether the address exists. */
export const LINK_EMAIL_MESSAGES = {
  invalid: tied`Opravte tvar e-mailové adresy.`,
  missing: tied`Napište e-mailovou adresu.`,
}

/** _Poslat odkaz znovu_ once per 5 minutes for each typed address, invited or not (`10c`). */
export const LINK_ADDRESS_LIMIT: Limit = { cap: 1, window: Temporal.Duration.from({ minutes: 5 }) }

/** And at most 20 an hour from one client, whatever the addresses (`security.md`). */
export const LINK_CLIENT_LIMIT: Limit = { cap: 20, window: Temporal.Duration.from({ hours: 1 }) }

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

/** A guest's name as typed with their vote (`13b`): trimmed, NFC, at most `MAX_GUEST_NAME`. */
export function checkGuestName(
  value: FormDataEntryValue | null,
): { ok: true; value: string } | { error: string; ok: false; value: string } {
  let typed = typeof value === 'string' ? value : ''
  let name = typed.normalize('NFC').trim()
  if (name === '') return { error: GUEST_NAME_MESSAGES.missing, ok: false, value: typed }
  if ([...name].length > MAX_GUEST_NAME) {
    return { error: GUEST_NAME_MESSAGES.long, ok: false, value: typed }
  }
  return { ok: true, value: name }
}

/** A meeting as an e-mail carries it. */
function noticeMeetingOf(meeting: Meeting): NoticeMeeting {
  return {
    deadline: meeting.deadline.toString(),
    description: meeting.description,
    durationMinutes: meeting.durationMinutes,
    hasMeet: meeting.hasMeet,
    key: meeting.key,
    place: meeting.place,
    slots: meeting.slots.map((slot) => slot.startsAt.toString({ smallestUnit: 'minute' })),
    timeZone: 'Europe/Prague',
    title: meeting.title,
  }
}

/**
 * What a limit key is made of never reaches the database: an address or an IP, as an HMAC under
 * a key of its own derived from the session secret, so that a copy of the database cannot be
 * tried against every IP.
 */
function limitKey(secret: Buffer, value: string): string {
  return createHmac('sha256', secret).update(value).digest('hex')
}

/** The session key of the address _Poslat odkaz znovu_ took, for the card after the redirect. */
const LINK_SENT_SESSION_KEY = 'linkSent'

/** The toast of a meeting created with nobody else to invite, the open link on (`17b`). */
export const CREATED_MESSAGE = 'Schůzka je založená.'

/* The open link's toasts, the canvas's words (`17b`, `17g`; copy thread `uc6129by`). */
export const OPEN_LINK_MESSAGES = {
  alreadyOff: 'Otevřený odkaz už je vypnutý.',
  changed: tied`Otevřený odkaz se mezitím změnil. Aktuální odkaz můžete zkopírovat.`,
  joined: tied`Jste mezi pozvanými. Schůzku najdete i v přehledu.`,
  off: 'Otevřený odkaz je vypnutý.',
  on: 'Otevřený odkaz je zapnutý.',
  reissued: tied`Nasdílejte nový odkaz tam, kde jste sdíleli původní. Starý už neplatí.`,
}

/** `17h`'s toast after the removal (copy `uc6129by`). */
export function removedMessage(who: string): string {
  return tied`Odebráno z pozvaných: ${who}.`
}

/*
 * The e-mails about changed dates or a cancellation that did not leave, by their notices' ids, for
 * the page their write redirects to; the addresses are read from the database, never kept in the
 * session.
 */
const UNREACHED_SESSION_KEY = 'unreached'

type Unreached = { about: UnreachedAbout; noticeIds: number[] }

function flashUnreached(context: PageContext, key: string, { about, noticeIds }: Unreached): void {
  if (noticeIds.length === 0) return
  let session = context.get(Session) as Session
  session.flash(UNREACHED_SESSION_KEY, { about, meetingKey: key, noticeIds })
}

function takeUnreached(context: PageContext, key: string): Unreached | null {
  let session = context.get(Session) as Session
  let value: unknown = session.get(UNREACHED_SESSION_KEY)
  if (value !== undefined) session.unset(UNREACHED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { about, meetingKey, noticeIds } = value as Record<string, unknown>
  if (meetingKey !== key || !Array.isArray(noticeIds)) return null
  if (about !== 'cancellation' && about !== 'dates-changed') return null
  return { about, noticeIds: noticeIds.filter((id): id is number => typeof id === 'number') }
}

/*
 * The meeting whose open link was just created, turned on or issued, so the page it redirects to
 * tints the block and focuses _Kopírovat_ until the next load (`17b`). By key, and taken once.
 */
const OPEN_LINK_FRESH_SESSION_KEY = 'openLinkFresh'

function flashOpenLinkFresh(context: PageContext, key: string): void {
  ;(context.get(Session) as Session).flash(OPEN_LINK_FRESH_SESSION_KEY, key)
}

function takeOpenLinkFresh(context: PageContext, key: string): boolean {
  let session = context.get(Session) as Session
  let value: unknown = session.get(OPEN_LINK_FRESH_SESSION_KEY)
  if (value === undefined) return false
  session.unset(OPEN_LINK_FRESH_SESSION_KEY)
  return value === key
}

/** The link a dialog showed, as its form sent it; `0` names none. */
function replacingOf(data: FormData): number {
  let value = data.get(REPLACING_FIELD)
  return typeof value === 'string' && /^\d{1,15}$/.test(value) ? Number(value) : 0
}

/** No answer of the open link is kept, nor does it tell the next page where it came from. */
function sharedHeaders(): Headers {
  return new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
}

/* The open link's form (`17c`) and its card (`17e`): the canvas's words (copy `uc6129by`). */
export const VISITOR_MESSAGES = {
  emailInvalid: tied`Zadejte e-mail ve tvaru jan.novak@external.test.`,
  emailMissing: tied`Vyplňte e-mail.`,
  emailNoAt: tied`Doplňte do e-mailové adresy zavináč.`,
  /* The 100 e-mails a day of one meeting, which the canvas does not draw (copy u3z3vfo5). */
  meetingLimit: tied`Zkuste si odkaz poslat zítra. Pro tuto schůzku už dnes další odkaz k potvrzení poslat nejde.`,
  nameMissing: tied`Vyplňte jméno.`,
  resent: tied`Odkaz byl odeslán znovu. Předchozí už neplatí.`,
}

/** The toast on the meeting after a confirmation link recorded the vote (`17f`). */
export const VOTE_CONFIRMED_MESSAGE = 'Hlas je zaznamenaný.'

/** After one whose every date the organiser removed in the meantime: no vote was written. */
export const DATES_GONE_MESSAGE = tied`Hlasujte prosím o nových termínech. Všechny termíny, o kterých jste hlasovali, už byly odebrány. Hlas se nezaznamenal.`

/** The same for somebody whose earlier vote still stands. */
export const VOTE_STANDS_MESSAGE = tied`Zkontrolujte prosím svůj hlas. Termíny, kterých se týkalo toto potvrzení, už nejsou v nabídce. Váš dřívější hlas dál platí.`

/** What a confirmation link's first opening came to, as the meeting says it. */
const ARRIVAL_TOASTS = {
  'dates-gone': { message: DATES_GONE_MESSAGE, tone: 'error' },
  recorded: { message: VOTE_CONFIRMED_MESSAGE, tone: 'neutral' },
  'vote-stands': { message: VOTE_STANDS_MESSAGE, tone: 'error' },
} as const satisfies Record<string, PageToast>

/** The longest address a mail server accepts in a path (RFC 5321). */
const MAX_EMAIL = 254

/* What the open link's form stamp is signed for, so no other form's stamp passes. */
export const VISITOR_FORM_PURPOSE = 'schuzky-open-link-drawn:'

/**
 * The last send of the open link's form in this browser: the meeting, its pending row (`null`
 * when the honeypot caught the send, which answers as sent and records nothing), the address
 * typed, and whether the form now drawn came from _Zadat jinou adresu_, whose send replaces that
 * row. Kept, not flashed, so _Poslat znovu_ and _Zadat jinou adresu_ find the row without an id in
 * the form; nobody can make the app resend another browser's.
 */
const OPEN_VOTE_SESSION_KEY = 'openVote'

/** Which page the form's `GET` draws once after a send: `17e`'s card or the filled form. */
const OPEN_VOTE_VIEW_SESSION_KEY = 'openVoteView'

/**
 * The meeting whose confirmation link a domain address opened before the sign-in, what came of its
 * vote, and when, so the meeting says so after the Google round trip (`17f`). Kept, not flashed: the
 * sign-in's own pages come between. A sign-in left unfinished leaves nothing to say later.
 */
const VOTE_CONFIRMED_SESSION_KEY = 'voteConfirmed'

/** How long the toast waits for the sign-in to come back. */
const VOTE_CONFIRMED_WAIT = Temporal.Duration.from({ minutes: 10 })

type OpenVote = {
  email: string
  isEditing: boolean
  meetingKey: string
  pendingId: number | null
}

function openVoteOf(context: PageContext, meetingKey: string): OpenVote | null {
  let value: unknown = (context.get(Session) as Session).get(OPEN_VOTE_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { email, isEditing, meetingKey: key, pendingId } = value as Record<string, unknown>
  if (key !== meetingKey || typeof email !== 'string') return null
  return {
    email,
    isEditing: isEditing === true,
    meetingKey,
    pendingId: typeof pendingId === 'number' ? pendingId : null,
  }
}

function keepOpenVote(context: PageContext, vote: OpenVote, view: 'edit' | 'sent'): void {
  let session = context.get(Session) as Session
  session.set(OPEN_VOTE_SESSION_KEY, vote)
  session.flash(OPEN_VOTE_VIEW_SESSION_KEY, view)
}

function takeOpenVoteView(context: PageContext): 'edit' | 'sent' | null {
  let session = context.get(Session) as Session
  let value: unknown = session.get(OPEN_VOTE_VIEW_SESSION_KEY)
  if (value !== undefined) session.unset(OPEN_VOTE_VIEW_SESSION_KEY)
  return value === 'edit' || value === 'sent' ? value : null
}

/** The toast after the Google round trip of a domain address's confirmation, taken once. */
function takeVoteConfirmed(context: PageContext, meetingKey: string): PageToast | undefined {
  let session = context.get(Session) as Session
  let value: unknown = session.get(VOTE_CONFIRMED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return undefined
  let { at, meetingKey: key, outcome } = value as Record<string, unknown>
  if (key !== meetingKey) return undefined
  session.unset(VOTE_CONFIRMED_SESSION_KEY)
  let recordedAt = typeof at === 'string' ? parseStamp(at) : null
  if (recordedAt === null) return undefined
  if (Temporal.Instant.compare(now(), recordedAt.add(VOTE_CONFIRMED_WAIT)) > 0) return undefined
  return ARRIVAL_TOASTS[
    outcome === 'dates-gone' || outcome === 'vote-stands' ? outcome : 'recorded'
  ]
}

/** The visitor's address as typed (`17c`): lower-cased, or why it is refused. */
function checkVisitorEmail(
  value: FormDataEntryValue | null,
): { ok: true; value: string } | { error: string; ok: false } {
  let email = normalizeAddress(typeof value === 'string' ? value : '')
  if (email === '') return { error: VISITOR_MESSAGES.emailMissing, ok: false }
  if (!email.includes('@')) return { error: VISITOR_MESSAGES.emailNoAt, ok: false }
  if (!isAddressShaped(email) || email.length > MAX_EMAIL) {
    return { error: VISITOR_MESSAGES.emailInvalid, ok: false }
  }
  return { ok: true, value: email }
}

/** The form's own key, which a second send of the same form is told by. */
function newSubmissionKey(): string {
  return randomBytes(16).toString('base64url')
}

function isSubmissionKey(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(value)
}

function json(body: SuggestionsAnswer | MembersAnswer, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' },
    status,
  })
}

/**
 * Lets only a member of an organiser group through (`12a`): anybody not signed in goes to the
 * sign-in page, anybody else on the domain gets a bare 403.
 */
export function requireOrganiser() {
  let signedIn = requireUser()
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, async () => {
      if (await canOrganise(context)) return next()
      return new Response('Forbidden', { status: 403 })
    })
  return middleware
}

/* What the page's helpers read of an action's context, loose as Settings' is. */
type PageContext = { get(key: unknown): unknown; render: AppContext['render'] }

/**
 * _Nová schůzka_ (`12a`–`12c`), its directory, its save, and the meeting's page (`/m/{key}`) as
 * far as voting needs it, for a domain invitee and a guest by the personal link (`10b`, `13b`),
 * with `10c` for everybody else: the not-invited card, the choice card and _Poslat odkaz znovu_.
 */
export default function createMeetingsController({
  calendar,
  calendarEvents,
  directory,
  domain,
  environment,
  guestCookie,
  guestLinks,
  invitableGroups,
  limits,
  meetings,
  notices,
  openLinks,
  origin,
  pendingVotes,
  reportError,
  sendNotice,
  users,
}: MeetingsDependencies) {
  let confirmation = createDateConfirmation({
    calendar,
    events: calendarEvents,
    meetings,
    origin,
  })
  let formSecrets = sessionSecrets(environment)
  let limitSecret = createHmac('sha256', formSecrets[0] ?? '')
    .update('schuzky:limit-keys')
    .digest()

  let inviteeResolver = createInviteeResolver({ directory, domain, invitableGroups })

  function organiserOf(user: SignedInUser): InvitedPerson {
    return { email: user.email, name: user.displayName }
  }

  async function renderForm(
    context: PageContext,
    user: SignedInUser,
    state: {
      errors?: MeetingFormErrors
      formCallout?: FormCallout
      listed?: ListedGroups
      values: MeetingFormValues
    },
    init?: ResponseInit,
  ): Promise<Response> {
    let values = state.values
    /* What was typed and not yet a chip stays typed, the addresses the form read included. */
    return context.render(
      <NewMeetingPage
        choices={await inviteeResolver.choicesOf(values, state.listed ?? new Map())}
        domain={domain}
        errors={state.errors ?? {}}
        formCallout={state.formCallout}
        minDay={pragueDate(now()).toString()}
        organiser={organiserOf(user)}
        toast={takeToast(context)}
        user={user}
        values={values}
      />,
      init,
    )
  }

  /**
   * Sends e-mails one by one and records how the line answered each; never throws. `name` says in
   * a report what did not leave, beside the meeting alone: never an address or a link.
   */
  async function deliver<Pending extends PendingEmail>(
    key: string,
    name: string,
    emails: readonly Pending[],
    noticeOf: (email: Pending, link: string) => Notice,
  ): Promise<{ failed: number[]; sent: number }> {
    let sent = 0
    let failed: number[] = []
    for (let email of emails) {
      let link =
        email.token === null ? meetingLink(origin, key) : guestLink(origin, key, email.token)
      let answer = await sendNotice(noticeOf(email, link))
      await notices.mark(email.noticeId, answer.ok ? 'sent' : 'failed')
      if (answer.ok) {
        sent += 1
      } else {
        failed.push(email.noticeId)
        reportError(new Error(`${name} of meeting ${key} not sent: ${answer.reason}`), 'mail')
      }
    }
    return { failed, sent }
  }

  function sendInvitations(
    organiser: { email: string; name: string },
    meeting: NoticeMeeting,
    invitations: readonly PendingEmail[],
  ): Promise<{ failed: number[]; sent: number }> {
    return deliver(meeting.key, 'Invitation', invitations, (invitation, link) => ({
      idempotencyKey: `${meeting.key}:invitation:${invitation.inviteeId}`,
      isGuest: invitation.isGuest,
      kind: 'invitation',
      link,
      meeting,
      organiser,
      to: invitation.email,
    }))
  }

  type Found = { invitee: MeetingInvitee; meeting: Meeting; organiserName: string }

  /** The meeting at the address, if the address can name one. */
  async function meetingAt(key: string): Promise<Meeting | null> {
    return /^[A-Za-z0-9_-]{1,64}$/.test(key) ? meetings.find(key, now()) : null
  }

  async function organiserNameOf(meeting: Meeting): Promise<string> {
    let organiserRow = meeting.invitees.find((invitee) => invitee.email === meeting.organiser)
    return (
      (await users.find(meeting.organiser))?.displayName ?? organiserRow?.name ?? meeting.organiser
    )
  }

  /** `Odkaz už neplatí` (`10c`), 410, and the meeting's cookie forgotten when it brought one. */
  async function endedLink(
    context: PageContext,
    ended: EndedLink,
    title: string,
    forgetKey?: string,
  ): Promise<Response> {
    let headers = new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    if (forgetKey !== undefined) headers.append('Set-Cookie', await guestCookie.forget(forgetKey))
    return context.render(<LinkEndedPage ended={ended} title={title} />, { headers, status: 410 })
  }

  /** Who is at a meeting's address, before anything is answered. */
  type Presence =
    /** An invitee: signed in, or a guest by the meeting cookie. */
    | { found: Found & { viewer: Viewer }; kind: 'invitee' }
    /** A meeting cookie whose link no longer holds, and who is signed in, if anybody. */
    | { ended: EndedLink; kind: 'ended-cookie'; user: SignedInUser | null }
    /** A signed-in user who is not invited. */
    | { kind: 'outsider'; organiserName: string; user: SignedInUser }
    | { kind: 'nobody' }

  /**
   * Who looks at the meeting, in this order: a signed-in invitee; a guest by the meeting cookie;
   * a cookie whose link no longer holds; a signed-in user who is not invited; and nobody. A
   * cookie this meeting does not know counts for nothing.
   */
  async function whoIsAt(
    context: PageContext & { request: Request },
    meeting: Meeting,
  ): Promise<Presence> {
    let organiserName = await organiserNameOf(meeting)
    let auth = context.get(Auth) as { identity?: SignedInUser; ok: boolean } | undefined
    let user = auth?.ok === true ? (auth.identity ?? null) : null
    let own = user === null ? undefined : meeting.invitees.find((each) => each.email === user.email)
    if (user !== null && own !== undefined) {
      return {
        found: { invitee: own, meeting, organiserName, viewer: { kind: 'domain', user } },
        kind: 'invitee',
      }
    }

    let token = await guestCookie.read(context.request)
    if (token !== null) {
      let access = await guestLinks.resolve(meeting, token, now())
      if (access.status === 'open') {
        let invitee = meeting.invitees.find((each) => each.id === access.inviteeId)
        if (invitee !== undefined) {
          let viewer: Viewer = { email: invitee.email, kind: 'guest', name: invitee.name ?? '' }
          return { found: { invitee, meeting, organiserName, viewer }, kind: 'invitee' }
        }
      }
      if (access.status === 'revoked') {
        return { ended: { reason: 'revoked' }, kind: 'ended-cookie', user }
      }
      if (access.status === 'ended') return { ended: access.ending, kind: 'ended-cookie', user }
    }

    if (user !== null) return { kind: 'outsider', organiserName, user }
    return { kind: 'nobody' }
  }

  /**
   * The meeting as `whoIsAt` finds its viewer: a cookie whose link no longer holds gets its card
   * and is forgotten, a signed-in user who is not invited gets `10c` with 403, and nobody is the
   * caller's to answer. 404 for no meeting.
   */
  async function viewerFor(
    context: PageContext & { request: Request },
    key: string,
  ): Promise<(Found & { viewer: Viewer }) | { meeting: Meeting; viewer: null } | Response> {
    let meeting = await meetingAt(key)
    if (meeting === null) return new Response('Not Found', { status: 404 })
    let presence = await whoIsAt(context, meeting)
    switch (presence.kind) {
      case 'invitee':
        return presence.found
      case 'ended-cookie':
        return endedLink(context, presence.ended, meeting.title, meeting.key)
      case 'outsider':
        return context.render(
          <NotInvitedPage
            account={presence.user.email}
            organiserName={presence.organiserName}
            title={meeting.title}
          />,
          { status: 403 },
        )
      case 'nobody':
        return { meeting, viewer: null }
    }
  }

  /**
   * The meeting for its organiser alone, signed in: 404 for no meeting, the sign-in for nobody,
   * 403 for anybody else.
   * The open link's dialogs and writes go through it (`17a`, `17b`).
   */
  async function organisedAt(
    context: PageContext & Parameters<typeof signInRedirect>[0],
    key: string,
  ): Promise<(Found & { viewer: Viewer }) | Response> {
    let found = await viewerFor(context, key)
    if (found instanceof Response) return found
    if (found.viewer === null) return signInRedirect(context)
    if (found.viewer.kind !== 'domain' || found.viewer.user.email !== found.meeting.organiser) {
      return new Response('Forbidden', { status: 403 })
    }
    return found
  }

  /**
   * The meeting for a page that changes it while it votes, once the calendar has been read; its
   * organiser is sent to the meeting when voting is over.
   */
  async function votingOrganisedAt(
    context: PageContext & Parameters<typeof signInRedirect>[0],
    key: string,
  ): Promise<{ meeting: Meeting; user: SignedInUser } | Response> {
    let found = await organisedAt(context, key)
    if (found instanceof Response) return found
    let read = await readCalendar(found.meeting.key)
    let meeting = read.isChanged ? await meetings.find(found.meeting.key, now()) : found.meeting
    if (found.viewer.kind !== 'domain' || meeting?.state !== 'voting') {
      if (read.isResolved) {
        flashToast(context, { message: CONFIRM_MESSAGES.confirmed, tone: 'neutral' })
      }
      return redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
    }
    return { meeting, user: found.viewer.user }
  }

  /** `14i`'s refusal when the meeting moved on meanwhile: the page shows how it stands now. */
  function extendRefused(context: PageContext, meeting: Meeting): Response {
    let message =
      meeting.state === 'voting'
        ? tied`Hlasování už běží do ${untilDay(meeting.deadline)}. Prodloužení se neuložilo.`
        : tied`Schůzka už nečeká na výběr termínu. Prodloužení se neuložilo.`
    flashToast(context, { message, tone: 'error' })
    return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
  }

  /**
   * `14c`'s question for the date `slot` names, with the Meet box as the meeting asked for it;
   * `null` when the meeting does not propose it, when it neither votes nor waits for its date, or
   * when the date has begun (`14a`).
   */
  function confirmQuestion(
    meeting: Meeting,
    slot: string,
    at: Temporal.Instant,
  ): ConfirmQuestion | null {
    let found = meeting.slots.find((each) => String(each.id) === slot)
    if (found === undefined || !canConfirm(meeting.state, found.startsAt, at)) return null
    return {
      endsAt: found.startsAt.add({ minutes: meeting.durationMinutes }),
      hasMeet: meeting.hasMeet,
      invited: meeting.invitees.length,
      kind: 'confirm',
      guests: meeting.invitees.filter((invitee) => invitee.kind === 'guest').length,
      slotId: found.id,
      startsAt: found.startsAt,
    }
  }

  /** What `14k` says in the dialog after a confirmation that did not go through. */
  function confirmError(result: ConfirmResult): ConfirmQuestion['error'] | null {
    switch (result.status) {
      case 'failed':
        return {
          message:
            result.reason === 'unavailable'
              ? CONFIRM_MESSAGES.unavailable
              : CONFIRM_MESSAGES.refused,
          tone: 'error',
        }
      case 'lost':
        return { message: CONFIRM_MESSAGES.lost, tone: 'error' }
      case 'in-flight':
        return { message: CONFIRM_MESSAGES.inFlight, tone: 'info' }
      default:
        return null
    }
  }

  /**
   * What the calendar says of meeting `key` before its page is drawn for an invitee or its
   * organiser: a pending confirmation whose event exists is finished, and a confirmed meeting's
   * event read for a move or a deletion (`14e`). Whether a pending confirmation was finished, and
   * whether anything was written.
   */
  async function readCalendar(key: string): Promise<{ isChanged: boolean; isResolved: boolean }> {
    let at = now()
    let isResolved = await confirmation.resolve(key, at)
    let meeting = await meetings.find(key, at)
    let isTaken = meeting !== null && (await confirmation.keepHonest(meeting, at))
    return { isChanged: isResolved || isTaken, isResolved }
  }

  /**
   * A confirmation refused before Google was called: the page shows how the meeting stands now,
   * and why (`14k`), a date the organiser has removed since included.
   */
  function confirmRefused(context: PageContext, meeting: Meeting, slot: string): Response {
    let date = meeting.slots.find((each) => String(each.id) === slot)
    let isOpen = meeting.state === 'voting' || meeting.state === 'pick'
    if (meeting.state === 'confirmed') {
      flashToast(context, { message: CONFIRM_MESSAGES.already, tone: 'neutral' })
    } else if (!isOpen) {
      flashToast(context, { message: CONFIRM_MESSAGES.notOpen, tone: 'error' })
    } else if (date !== undefined) {
      let at = now()
      let isAnyAhead = meeting.slots.some((each) => canConfirm(meeting.state, each.startsAt, at))
      flashToast(context, {
        message: isAnyAhead ? CONFIRM_MESSAGES.begun : CONFIRM_MESSAGES.allBegun,
        tone: 'error',
      })
    } else {
      flashToast(context, { message: CONFIRM_MESSAGES.removed, tone: 'error' })
    }
    return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
  }

  /** Somebody who came through the open link, by the id in the address (`17h`). */
  function joinedAt(meeting: Meeting, id: string): MeetingInvitee | undefined {
    return meeting.invitees.find(
      (invitee) => String(invitee.id) === id && invitee.arrivedVia === 'open-link',
    )
  }

  /** Back to the meeting, where the toast says what the open link's write did. */
  function backToMeeting(
    context: PageContext,
    key: string,
    message: string,
    isFresh = false,
  ): Response {
    flashToast(context, { message, tone: 'neutral' })
    if (isFresh) flashOpenLinkFresh(context, key)
    return redirect(routes.meetings.show.href({ key }), 303)
  }

  /** What `17b`'s dialogs did, as the page after them says it. */
  function afterChange(
    context: PageContext,
    key: string,
    result: ChangeResult,
    done: string,
    isDoneFresh: boolean,
  ): Response {
    switch (result) {
      case 'done':
        return backToMeeting(context, key, done, isDoneFresh)
      case 'changed':
        return backToMeeting(context, key, OPEN_LINK_MESSAGES.changed, true)
      case 'off':
        return backToMeeting(context, key, OPEN_LINK_MESSAGES.alreadyOff)
    }
  }

  /**
   * `17g`'s card, with the headers of every answer of the open link; from a confirmation e-mail
   * it says the vote did not count.
   */
  function sharedEnded(
    context: PageContext,
    ended: SharedLinkEnd,
    title: string,
    isFromEmail = false,
  ): Response {
    let page = <SharedLinkEndedPage ended={ended} isFromEmail={isFromEmail} title={title} />
    return context.render(page, {
      headers: sharedHeaders(),
      status: ended.reason === 'full' ? 409 : 410,
    })
  }

  /** The address and the meeting the card after _Poslat odkaz znovu_ is for, read once. */
  function takeLinkSent(context: PageContext, key: string): string | null {
    let session = context.get(Session) as Session
    let flashed: unknown = session.get(LINK_SENT_SESSION_KEY)
    if (flashed !== undefined) session.unset(LINK_SENT_SESSION_KEY)
    if (typeof flashed !== 'object' || flashed === null) return null
    let { email, meetingKey } = flashed as Record<string, unknown>
    return meetingKey === key && typeof email === 'string' ? email : null
  }

  /** The choice card (`10c`), with what a refused send brought back. */
  function renderChoice(
    context: PageContext,
    meetingKey: string,
    state: { email?: string; error?: string; refusal?: string } = {},
    init?: ResponseInit,
  ): Response {
    return context.render(
      <GuestChoicePage
        domain={domain}
        email={state.email ?? ''}
        error={state.error}
        meetingKey={meetingKey}
        refusal={state.refusal}
      />,
      init,
    )
  }

  /** What the organiser alone gets on the meeting's page (`14a`, `14b`, `14j`, `17b`). */
  async function organiserPartsOf(
    context: PageContext,
    found: Found & { viewer: Viewer },
    question?: MeetingQuestion,
    isVoteFormOpen = false,
  ): Promise<OrganiserParts | undefined> {
    let { meeting, viewer } = found
    if (viewer.kind !== 'domain' || viewer.user.email !== meeting.organiser) return undefined
    let at = now()
    let isVoting = meeting.state === 'voting'
    let link = isVoting ? meeting.openLink : null
    let isFresh = takeOpenLinkFresh(context, meeting.key)
    let unreached = takeUnreached(context, meeting.key)
    let addresses =
      unreached === null ? [] : await notices.failedAddresses(meeting.key, unreached.noticeIds)
    let waiting = withoutVote(meeting)
    let recipients = waiting.domain.length + waiting.guests.length
    let reminder =
      isVoting && recipients > 0
        ? reminderBlock(
            await meetings.reminderState({ at, key: meeting.key }),
            recipients,
            meeting.deadline,
            at,
          )
        : null
    return {
      canCancel: canCancel(meeting.state),
      canEdit: isVoting,
      canExtend: canExtend(meeting),
      canInvite: isVoting && (await canOrganise(context as Parameters<typeof canOrganise>[0])),
      canTurnOnLink: isVoting && meeting.openLink === null,
      isVoteFormOpen: isVoting && isVoteFormOpen,
      reminderRefusal: reminder,
      openLink:
        link === null
          ? null
          : {
              createdAt: link.createdAt,
              isFresh,
              joined: meeting.invitees.filter((each) => each.arrivedVia === 'open-link').length,
              url: sharedLink(origin, meeting.key, link.key),
            },
      question,
      unreached:
        unreached === null || addresses.length === 0 ? null : { about: unreached.about, addresses },
    }
  }

  /** `14f`'s form over the meeting as it is now, as it was sent where it was refused. */
  async function renderEdit(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    refused?: {
      areDatesKept?: boolean
      errors?: EditFormErrors
      form: EditFormValues
      formCallout?: EditCallout
      status: number
    },
  ): Promise<Response> {
    let at = now()
    let current = editableOf(meeting)
    let { remaining } = await meetings.reminderState({ at, key: meeting.key })
    let { errors, values } =
      refused === undefined
        ? { errors: {}, values: storedForm(current) }
        : redrawnForm(current, refused.form, refused.errors ?? {}, refused.areDatesKept ?? true)
    return context.render(
      <EditMeetingPage
        at={at}
        errors={errors}
        formCallout={refused?.formCallout}
        meeting={meeting}
        minDay={pragueDate(at).toString()}
        remainingEmails={remaining}
        toast={takeToast(context)}
        user={user}
        values={values}
      />,
      { status: refused?.status ?? 200 },
    )
  }

  function canExtend(meeting: Meeting): boolean {
    return meeting.state === 'pick' && lastExtensionDay(meeting.slots, pragueDate(now())) !== null
  }

  /**
   * The meeting a form was sent for after voting ended. A confirmation that lost its answer is
   * finished first when its event exists, so nobody is told to extend voting on a confirmed date.
   */
  async function pastVoting(meeting: Meeting, at: Temporal.Instant): Promise<Meeting> {
    if (meeting.state !== 'pick' || !(await confirmation.resolve(meeting.key, at))) return meeting
    return (await meetings.find(meeting.key, at)) ?? meeting
  }

  /**
   * An edit sent for a meeting that no longer votes: the form again while voting can be extended
   * (`14g`), else what was typed as text, or only a toast when nothing typed is worth keeping
   * (`14n`).
   */
  function editTooLate(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    form: EditFormValues,
  ): Promise<Response> | Response {
    if (canExtend(meeting)) {
      let formCallout: EditCallout = { message: VOTING_ENDED_MESSAGE, tone: 'error' }
      return renderEdit(context, user, meeting, { form, formCallout, status: 409 })
    }
    let isConfirmed = meeting.state === 'confirmed'
    let isCancelled = meeting.state === 'cancelled'
    let { description, place, starts, title } = unsavedTexts(editableOf(meeting), form)
    let dates = isConfirmed
      ? undefined
      : starts.map((start) => `${shortDay(start.toPlainDate())}, ${wallTime(start)}`).join('\n')
    let unsaved = [
      { label: 'Název', text: title },
      { label: 'Popis', text: description },
      { label: 'Místo', text: place },
      { label: 'Nové termíny', text: dates },
    ].flatMap(({ label, text }) => (text === undefined || text === '' ? [] : [{ label, text }]))
    if (unsaved.length === 0) {
      let message = VOTING_OVER_MESSAGE
      if (isConfirmed) message = ALREADY_CONFIRMED_MESSAGE
      if (isCancelled) message = ALREADY_CANCELLED_MESSAGE
      flashToast(context, { message, tone: 'error' })
      return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
    }
    let at = now()
    let hasDateAhead = meeting.slots.some((slot) => canConfirm(meeting.state, slot.startsAt, at))
    let message = votingOverText(hasDateAhead)
    if (isConfirmed) message = CONFIRMED_MEANWHILE_MESSAGE
    if (isCancelled) message = ALREADY_CANCELLED_MESSAGE
    return context.render(
      <UnsavedEditPage meeting={meeting} message={message} unsaved={unsaved} user={user} />,
      { status: 409 },
    )
  }

  /** `14l`'s page over the meeting as it is now, with the selection a refused send brought back. */
  async function renderInvite(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    refused?: {
      error?: string
      formCallout?: InviteCallout
      listed?: ListedGroups
      status: number
      values: InviteeValues
    },
  ): Promise<Response> {
    let at = now()
    let { remaining } = await meetings.reminderState({ at, key: meeting.key })
    let values = refused?.values
    return context.render(
      <InvitePage
        choices={
          values === undefined
            ? []
            : await inviteeResolver.choicesOf(values, refused?.listed ?? new Map())
        }
        domain={domain}
        error={refused?.error}
        formCallout={refused?.formCallout}
        isAfterSend={refused !== undefined}
        meeting={meeting}
        remainingEmails={remaining}
        spent={
          /* A refusal about the voting itself goes first: the selection stays with it. */
          remaining === 0 && meeting.state === 'voting'
            ? inviteSpentText(votingTomorrow(meeting, pragueDate(at)), refused !== undefined)
            : undefined
        }
        toast={takeToast(context)}
        typed={values?.invitedTyped ?? ''}
        user={user}
      />,
      { status: refused?.status ?? 200 },
    )
  }

  /** What the toast says after _Pozvat_ (`14m`). */
  function invitedToast(sent: number, failed: number, skipped: number): PageToast {
    if (sent + failed === 0) return { message: INVITE_TEXT.everybodyInvited, tone: 'neutral' }
    if (failed > 0) {
      return {
        detail: REMIND_UNREACHED,
        message: partlyInvitedMessage(sent, failed),
        tone: 'error',
      }
    }
    return {
      detail: skipped === 0 ? undefined : skippedText(skipped),
      message: sentMessage(sent),
      tone: 'neutral',
    }
  }

  /** Tells everybody who had voted how the dates changed (`14h`), and how many it reached. */
  function sendChanges(
    meeting: Meeting,
    organiser: { email: string; name: string },
    saved: Extract<EditResult, { status: 'saved' }>,
    at: Temporal.Instant,
  ): Promise<{ failed: number[]; sent: number }> {
    let carried = noticeMeetingOf(meeting)
    let added = saved.added.map((start) => start.toString({ smallestUnit: 'minute' }))
    return deliver(meeting.key, 'Changed dates', saved.changes, (change, link) => ({
      added,
      idempotencyKey: `${meeting.key}:dates-changed:${change.inviteeId}:${stamp(at)}`,
      isGuest: change.isGuest,
      keepsVote: change.keepsVote,
      kind: 'dates-changed',
      link,
      meeting: carried,
      organiser,
      removed: change.removed.map(({ startsAt, vote }) => ({
        start: startsAt.toString({ smallestUnit: 'minute' }),
        vote,
      })),
      to: change.email,
    }))
  }

  /** Tells everybody invited but the organiser that the meeting is cancelled (`14u`). */
  function sendCancellations(
    meeting: Meeting,
    organiser: { email: string; name: string },
    cancellations: readonly PendingEmail[],
    at: Temporal.Instant,
  ): Promise<{ failed: number[]; sent: number }> {
    let carried = noticeMeetingOf(meeting)
    let dates = cancelledDates(meeting, at).map(({ endsAt, startsAt }) => ({
      end: endsAt.toString({ smallestUnit: 'minute' }),
      start: startsAt.toString({ smallestUnit: 'minute' }),
    }))
    return deliver(meeting.key, 'Cancellation', cancellations, (cancellation, link) => ({
      dates,
      idempotencyKey: `${meeting.key}:cancellation:${cancellation.inviteeId}`,
      isGuest: cancellation.isGuest,
      kind: 'cancellation',
      link,
      meeting: carried,
      organiser,
      to: cancellation.email,
    }))
  }

  /** `14q`'s question: who the app writes to, and whether the open link stops holding too. */
  function cancelQuestion(meeting: Meeting, error?: string): CancelQuestion {
    let waiting = withoutVote(meeting)
    return {
      error,
      hasOpenLink: meeting.state === 'voting' && meeting.openLink !== null,
      kind: 'cancel',
      recipients: meeting.invitees.filter((each) => each.email !== meeting.organiser).length,
      title: meeting.title,
      withoutVote: waiting.domain.length + waiting.guests.length,
    }
  }

  /**
   * A cancellation of a meeting that can be cancelled no more: the page shows how it stands now,
   * and why (`14r`). Cancelled already is what the organiser wanted, so that toast is quiet.
   */
  function cancelRefused(context: PageContext, meeting: Meeting, at: Temporal.Instant): Response {
    let event = meeting.confirmedEvent
    let isOver =
      meeting.state === 'past' ||
      (event !== null && Temporal.Instant.compare(pragueInstant(event.endsAt), at) <= 0)
    if (meeting.state === 'cancelled') {
      flashToast(context, { message: CANCEL_TEXT.already, tone: 'neutral' })
    } else {
      let message = isOver ? CANCEL_TEXT.over : CANCEL_TEXT.confirmed
      flashToast(context, { message, tone: 'error' })
    }
    return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
  }

  /**
   * The meeting's page, with the viewer's vote as sent or as a refused form brought it back; the
   * organiser's form open only at its own address or after a refused send (`14a`).
   */
  async function renderMeeting(
    context: PageContext,
    found: Found & { viewer: Viewer },
    refused?: { choices: Map<number, VoteValue>; missing: Set<number> },
    init?: ResponseInit,
    question?: MeetingQuestion,
    isVoteFormOpen = false,
  ): Promise<Response> {
    let { invitee, meeting, organiserName, viewer } = found
    let sent = new Map(
      meeting.votes
        .filter((vote) => vote.inviteeId === invitee.id)
        .map((vote) => [vote.slotId, vote.value]),
    )
    let ballot: OwnBallot = {
      choices: refused?.choices ?? sent,
      inviteeId: invitee.id,
      missing: refused?.missing ?? new Set(),
      votedAt: invitee.votedAt,
      withoutVote: new Set(slotsWithoutVote(meeting, invitee)),
    }
    /* One clock read, so the overview's begun dates and the page's sentences agree. */
    let at = now()
    return context.render(
      <MeetingPage
        at={at}
        ballot={ballot}
        meeting={meeting}
        organiserName={organiserName}
        organiserParts={await organiserPartsOf(context, found, question, isVoteFormOpen)}
        overview={overviewFor(meeting, invitee.email, organiserName, at)}
        status={meetingStatusFor(meeting, invitee.email)}
        toast={takeToast(context) ?? takeVoteConfirmed(context, meeting.key)}
        viewer={viewer}
      />,
      init,
    )
  }

  /** The visitor's form (`17c`), empty or as a refused send or _Zadat jinou adresu_ brought it. */
  async function renderVisitor(
    context: PageContext,
    meeting: Meeting,
    linkKey: string,
    state: Partial<Omit<VisitorForm, 'domain' | 'drawnAt' | 'linkKey'>> & {
      choices?: ReadonlyMap<number, VoteValue>
      missing?: ReadonlySet<number>
    } = {},
    status = 200,
  ): Promise<Response> {
    let organiserName = await organiserNameOf(meeting)
    let viewer: Viewer = {
      domain,
      drawnAt: signFormStamp(VISITOR_FORM_PURPOSE, formSecrets, now()),
      email: state.email ?? '',
      emailError: state.emailError,
      isEditingEmail: state.isEditingEmail,
      kind: 'visitor',
      linkKey,
      name: state.name ?? '',
      nameError: state.nameError,
      refusal: state.refusal,
    }
    let ballot: OwnBallot = {
      choices: state.choices ?? new Map(),
      inviteeId: null,
      missing: state.missing ?? new Set(),
      votedAt: null,
      withoutVote: new Set(),
    }
    let at = now()
    return context.render(
      <MeetingPage
        at={at}
        ballot={ballot}
        meeting={meeting}
        organiserName={organiserName}
        overview={overviewFor(meeting, null, organiserName, at)}
        status={visitorStatusFor(meeting)}
        toast={takeToast(context)}
        viewer={viewer}
      />,
      { headers: sharedHeaders(), status },
    )
  }

  /** `17e`'s card, with a limit's sentence over it after a refused _Poslat znovu_. */
  function renderSent(
    context: PageContext,
    meeting: Meeting,
    linkKey: string,
    email: string,
    refusal?: string,
    status = 200,
  ): Response {
    return context.render(
      <ConfirmationSentPage
        email={email}
        linkKey={linkKey}
        meetingKey={meeting.key}
        refusal={refusal}
        title={meeting.title}
        toast={takeToast(context)}
      />,
      { headers: sharedHeaders(), status },
    )
  }

  /** The sentence of a refused send of the open link's form (`17c`, `17e`). */
  function refusalOf(
    meeting: Meeting,
    result: Exclude<SubmitResult, { status: 'sent' }>,
    at: Temporal.Instant,
  ): string {
    switch (result.status) {
      case 'ended':
        return sharedEndSentence(result.ended, meeting.title)
      case 'address-limit':
        return linkLimitMessage(
          Math.max(1, Math.ceil(result.freeAt.since(at).total({ unit: 'minutes' }))),
        )
      case 'meeting-limit':
        return VISITOR_MESSAGES.meetingLimit
    }
  }

  /** The open link's limit per client IP; the refusal's sentence, or `null` when it holds. */
  async function clientRefusal(
    context: PageContext & { request: Request },
    at: Temporal.Instant,
  ): Promise<string | null> {
    await limits.sweep(at.subtract(CONFIRMATION_CLIENT_LIMIT.window))
    let key = limitKey(limitSecret, clientAddress(context.request, environment))
    if (await limits.reserve('open-client', key, CONFIRMATION_CLIENT_LIMIT, at)) return null
    let free = await limits.nextFreeAt('open-client', key, CONFIRMATION_CLIENT_LIMIT, at)
    return linkClientLimitMessage(Math.max(1, Math.ceil(free.since(at).total({ unit: 'minutes' }))))
  }

  /**
   * Sends the confirmation e-mail (`17f`), not awaited, so an invited address answers no slower
   * than a stranger's, and records how the line answered.
   */
  async function sendConfirmation(
    meeting: Meeting,
    email: string,
    sent: Extract<SubmitResult, { status: 'sent' }>,
  ): Promise<void> {
    let notice: VoteConfirmation = {
      idempotencyKey: `${meeting.key}:vote-confirmation:${sent.noticeId}`,
      kind: 'vote-confirmation',
      link: guestLink(origin, meeting.key, sent.token),
      meeting: noticeMeetingOf(meeting),
      organiser: { email: meeting.organiser, name: await organiserNameOf(meeting) },
      to: email,
    }
    void sendNotice(notice)
      .then(async (answer) => {
        await notices.mark(sent.noticeId, answer.ok ? 'sent' : 'failed')
        if (answer.ok) return
        /* The meeting and the failure only: never an address or a link. */
        reportError(
          new Error(`Vote confirmation of meeting ${meeting.key} not sent: ${answer.reason}`),
          'mail',
        )
      })
      .catch(() => {
        reportError(new Error(`Vote confirmation of meeting ${meeting.key} failed`), 'mail')
      })
  }

  /**
   * A confirmed domain address goes to the meeting signed in as itself (`17f`): at once when this
   * browser is, through the Google sign-in otherwise, which comes back to `/m/{key}` and never
   * sees the token.
   */
  async function domainArrival(
    context: PageContext & Parameters<typeof signInRedirect>[0],
    meeting: Meeting,
    email: string,
    /** What came of the vote; `null` when the link was opened before. */
    outcome: keyof typeof ARRIVAL_TOASTS | null,
  ): Promise<Response> {
    let back = routes.meetings.show.href({ key: meeting.key })
    let auth = context.get(Auth) as { identity?: SignedInUser; ok: boolean } | undefined
    let response: Response
    if (auth?.ok === true && auth.identity?.email === email) {
      if (outcome !== null) flashToast(context, ARRIVAL_TOASTS[outcome])
      response = redirect(back, 303)
    } else {
      if (outcome !== null) {
        ;(context.get(Session) as Session).set(VOTE_CONFIRMED_SESSION_KEY, {
          at: stamp(now()),
          meetingKey: meeting.key,
          outcome,
        })
      }
      response = await signInRedirect(context, back)
    }
    for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
    return response
  }

  return createController(routes.meetings, {
    actions: {
      new: {
        middleware: [requireOrganiser()],
        async handler(context) {
          let user = context.auth.identity
          return renderForm(context, user, { values: emptyMeetingForm(newSubmissionKey()) })
        },
      },

      directory: {
        middleware: [requireOrganiser()],
        async handler(context) {
          let params = context.url.searchParams
          let allowed = await invitableGroups.emails()
          let organiser = context.auth.identity.email

          let group = params.get('group')
          if (group !== null) {
            let email = normalizeAddress(group)
            if (!allowed.has(email)) return json({ status: 'unknown-group' })
            let answer = await directory.members(email)
            if (answer.status !== 'ok') return json({ status: answer.status })
            return json({
              members: answer.members.map((member) => ({
                email: normalizeAddress(member.email),
                name: member.name,
              })),
              name: answer.name,
              status: 'ok',
            })
          }

          let query = (params.get('q') ?? '').trim()
          if (query.length < MIN_QUERY) return json({ groups: [], people: [], status: 'ok' })
          let answer = await directory.search(query)
          if (answer.status !== 'ok') return json({ status: 'unavailable' })
          return json({
            groups: answer.groups.filter((found) => allowed.has(normalizeAddress(found.email))),
            people: answer.people
              .filter((person) => normalizeAddress(person.email) !== organiser)
              .slice(0, MAX_SUGGESTED_PEOPLE),
            status: 'ok',
          })
        },
      },

      create: {
        middleware: [requireOrganiser()],
        async handler(context) {
          let user = context.auth.identity
          let at = now()
          let data = context.get(FormData)
          let check = checkMeetingForm(data, user.email, at)
          let values = check.values
          if (!isSubmissionKey(values.submission)) values.submission = newSubmissionKey()
          /* The addresses the box read become chips; what it held is spent. */
          values = withTypedAsChips(values)
          values.invitees = values.invitees.filter((email) => email !== user.email)

          let refuse = (state: Omit<Parameters<typeof renderForm>[2], 'values'>, status = 400) =>
            renderForm(context, user, { ...state, values }, { status })

          if (!check.ok) return refuse({ errors: check.errors })
          let draft = check.draft

          let { asked, listed, outcome } = await inviteeResolver.resolve(
            draft.people,
            draft.groups,
            values,
          )
          /* A group typed as a person is drawn back as the group it is, counted. */
          values.groups = asked.groups
          values.invitees = asked.invitees
          if (outcome.status === 'refused') {
            return refuse({ errors: { invitees: groupRefusedMessage(outcome.group) }, listed })
          }
          if (outcome.status === 'unavailable') {
            return refuse({ formCallout: { message: GROUPS_UNAVAILABLE_MESSAGE }, listed })
          }
          let others = outcome.people.filter((person) => person.email !== user.email)
          /* An empty group, or one of nobody but the organiser, invites nobody (`12a`), unless the
             open link brings the rest (`17a`). */
          if (others.length === 0 && !draft.hasOpenLink) {
            return refuse({ errors: { invitees: MESSAGES.nobodyInGroups(listed.size) }, listed })
          }
          if (others.length + 1 > MAX_INVITEES) {
            return refuse({ errors: { invitees: MESSAGES.tooManyInvitees }, listed })
          }
          let invitees: NewInvitee[] = [
            { email: user.email, kind: 'domain', name: user.displayName, viaGroup: null },
            ...(await inviteeResolver.named(others)),
          ]

          let result = await meetings.create({
            areVotesVisible: draft.areVotesVisible,
            at,
            deadline: draft.deadline,
            description: draft.description,
            durationMinutes: draft.durationMinutes,
            hasMeet: draft.hasMeet,
            hasOpenLink: draft.hasOpenLink,
            invitees,
            organiser: user.email,
            place: draft.place,
            slots: draft.slots,
            submissionKey: values.submission,
            title: draft.title,
          })

          if (result.status === 'meeting-cap') {
            return refuse({ formCallout: { message: MEETING_CAP_MESSAGE }, listed }, 429)
          }
          if (result.status === 'notice-cap') {
            return refuse(
              { formCallout: { message: noticeCapMessage(result.remaining) }, listed },
              429,
            )
          }
          if (result.status === 'existing') {
            return redirect(routes.meetings.show.href({ key: result.key }), 303)
          }

          let { failed, sent } = await sendInvitations(
            { email: user.email, name: user.displayName },
            {
              deadline: draft.deadline.toString(),
              description: draft.description,
              durationMinutes: draft.durationMinutes,
              hasMeet: draft.hasMeet,
              key: result.key,
              place: draft.place,
              slots: draft.slots.map((start) => start.toString({ smallestUnit: 'minute' })),
              timeZone: 'Europe/Prague',
              title: draft.title,
            },
            result.invitations,
          )
          flashToast(
            context,
            failed.length > 0
              ? {
                  detail: REMIND_UNREACHED,
                  message: partlySentMessage(sent, failed.length),
                  tone: 'error',
                }
              : { message: sent === 0 ? CREATED_MESSAGE : sentMessage(sent), tone: 'neutral' },
          )
          if (draft.hasOpenLink) flashOpenLinkFresh(context, result.key)
          return redirect(routes.meetings.show.href({ key: result.key }), 303)
        },
      },

      show: {
        async handler(context) {
          let found = await viewerFor(context, context.params.key)
          if (found instanceof Response) return found
          /* Google is asked only for somebody the meeting invites, never for a passer-by. */
          if (found.viewer !== null) {
            let read = await readCalendar(found.meeting.key)
            let isOrganiser =
              found.viewer.kind === 'domain' && found.viewer.user.email === found.meeting.organiser
            if (read.isResolved && isOrganiser) {
              flashToast(context, { message: CONFIRM_MESSAGES.confirmed, tone: 'neutral' })
              return redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
            }
            if (read.isChanged) {
              found = await viewerFor(context, context.params.key)
              if (found instanceof Response) return found
            }
          }
          if (found.viewer === null) {
            let sentTo = takeLinkSent(context, found.meeting.key)
            if (sentTo !== null) {
              return context.render(<LinkSentPage email={sentTo} meetingKey={found.meeting.key} />)
            }
            /* A browser whose sign-in ran out is told so once, on the sign-in page. */
            if (await hasSignInExpired(context)) return signInRedirect(context)
            return renderChoice(context, found.meeting.key)
          }
          return renderMeeting(context, found)
        },
      },

      edit: {
        async handler(context) {
          let found = await votingOrganisedAt(context, context.params.key)
          if (found instanceof Response) return found
          return renderEdit(context, found.user, found.meeting)
        },
      },

      saveEdit: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          if (found.viewer.kind !== 'domain') return new Response('Forbidden', { status: 403 })
          let { user } = found.viewer
          let { key } = found.meeting
          let form = readEditForm(context.get(FormData))
          let at = now()
          let current = async () => (await meetings.find(key, at)) ?? found.meeting
          if (found.meeting.state !== 'voting') {
            return editTooLate(context, user, await pastVoting(found.meeting, at), form)
          }

          let settlement = await confirmation.settle(key, at)
          if (settlement.status === 'waiting') {
            let formCallout: EditCallout = {
              message: confirmingText(settlement.isCalendarAnswering),
              tone: 'error',
            }
            return renderEdit(context, user, await current(), { form, formCallout, status: 409 })
          }
          let dropping = settlement.status === 'clear' ? settlement.dropping : null
          let result = await meetings.edit({ at, dropping, form, key })
          let meeting = await current()
          switch (result.status) {
            case 'refused':
              return renderEdit(context, user, meeting, {
                errors: result.errors,
                form,
                status: 400,
              })
            case 'not-voting':
              return editTooLate(context, user, meeting, form)
            case 'confirming':
              return renderEdit(context, user, meeting, {
                form,
                formCallout: { message: confirmingText(true), tone: 'error' },
                status: 409,
              })
            case 'locks-changed':
              return renderEdit(context, user, meeting, {
                /* Hidden votes lock no date, so the marks and the new dates stay. */
                areDatesKept: result.change === 'votes-hidden',
                errors: result.errors,
                form,
                formCallout: {
                  message: locksChangedText(result.change, {
                    hasRemoved: form.removedSlots.length > 0,
                    hasRewritten: hasRewrittenDate(editableOf(meeting), form),
                  }),
                  tone: 'error',
                },
                status: 409,
              })
            case 'notice-cap':
              return renderEdit(context, user, meeting, {
                form,
                formCallout: {
                  message: changesCapText({
                    hasAdded: form.slots.length > 0,
                    hasRemoved: form.removedSlots.length > 0,
                    recipients: result.recipients,
                    remaining: result.remaining,
                    tomorrow: votingTomorrow(meeting, pragueDate(at)),
                  }),
                  tone: 'warning',
                },
                status: 429,
              })
            case 'saved':
              break
          }

          let organiser = { email: user.email, name: user.displayName }
          let { failed, sent } = await sendChanges(meeting, organiser, result, at)
          flashUnreached(context, key, { about: 'dates-changed', noticeIds: failed })
          flashToast(context, {
            detail: sent > 0 ? changesSentText(sent) : undefined,
            message: EDIT_TEXT.saved,
            tone: 'neutral',
          })
          return redirect(routes.meetings.show.href({ key }), 303)
        },
      },

      invite: {
        async handler(context) {
          let found = await votingOrganisedAt(context, context.params.key)
          if (found instanceof Response) return found
          /* New addresses get what the meeting says, so it takes the right to create one. */
          if (!(await canOrganise(context))) return new Response('Forbidden', { status: 403 })
          return renderInvite(context, found.user, found.meeting)
        },
      },

      sendInvite: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          if (found.viewer.kind !== 'domain' || !(await canOrganise(context))) {
            return new Response('Forbidden', { status: 403 })
          }
          let { user } = found.viewer
          let { key } = found.meeting
          let at = now()
          let current = async () => (await meetings.find(key, at)) ?? found.meeting
          let values = withTypedAsChips(readInvitees(context.get(FormData)))
          let listed: ListedGroups = new Map()
          let refuse = async (
            state: { error?: string; formCallout?: InviteCallout },
            status = 400,
          ): Promise<Response> =>
            renderInvite(context, user, await current(), { ...state, listed, status, values })
          /* Voting is over: the selection waits only while voting can be extended (`14m`). */
          let tooLate = (meeting: Meeting): Promise<Response> | Response => {
            if (canExtend(meeting)) {
              return refuse(
                { formCallout: { message: INVITE_TEXT.votingEnded, tone: 'error' } },
                409,
              )
            }
            let message = INVITE_TEXT.votingOver
            if (meeting.state === 'confirmed') message = INVITE_TEXT.alreadyConfirmed
            if (meeting.state === 'cancelled') message = INVITE_TEXT.alreadyCancelled
            flashToast(context, { message, tone: 'error' })
            return redirect(routes.meetings.show.href({ key }), 303)
          }

          if (found.meeting.state !== 'voting') {
            return tooLate(await pastVoting(found.meeting, at))
          }
          let { error, groups, people } = checkAsked(values)
          if (error !== undefined) return refuse({ error })
          if (people.length === 0 && groups.length === 0) {
            return refuse({ error: INVITE_TEXT.nobodyChosen })
          }
          /* Checked before the directory is asked for names, the groups' members once they are
             listed too, so a form cannot make it look up more people than a meeting holds. */
          let invited = new Set(found.meeting.invitees.map((invitee) => invitee.email))
          let isTooMany = (emails: readonly string[]) =>
            invited.size + emails.filter((email) => !invited.has(email)).length > MAX_INVITEES
          let refuseTooMany = () =>
            refuse({ error: tied`${tooManyText(invited.size, values.groups.length > 0)}` })
          if (isTooMany(people)) return refuseTooMany()

          let resolved = await inviteeResolver.resolve(people, groups, values)
          /* A group typed as a person is drawn back as the group it is, counted. */
          values = { ...values, ...resolved.asked }
          listed = resolved.listed
          if (resolved.outcome.status === 'refused') {
            return refuse({ error: groupRefusedMessage(resolved.outcome.group) })
          }
          if (resolved.outcome.status === 'unavailable') {
            return refuse({
              formCallout: { message: INVITE_TEXT.groupUnavailable, tone: 'warning' },
            })
          }
          /* Not the toast of a selection invited already: here somebody is still to be chosen. */
          if (resolved.outcome.people.length === 0) {
            return refuse({ error: onlyEmptyGroupsText(listed.size) })
          }
          if (isTooMany(resolved.outcome.people.map((person) => person.email))) {
            return refuseTooMany()
          }

          let settlement = await confirmation.settle(key, at)
          if (settlement.status === 'waiting') {
            let message = invitingWaitsText(settlement.isCalendarAnswering)
            return refuse({ formCallout: { message, tone: 'error' } }, 409)
          }
          let result = await meetings.invite({
            at,
            dropping: settlement.status === 'clear' ? settlement.dropping : null,
            invitees: await inviteeResolver.named(resolved.outcome.people),
            key,
          })
          switch (result.status) {
            case 'not-voting':
              return tooLate(await current())
            case 'confirming':
              return refuse(
                { formCallout: { message: invitingWaitsText(true), tone: 'error' } },
                409,
              )
            case 'too-many':
              return refuse({
                error: tied`${tooManyText(MAX_INVITEES - result.room, values.groups.length > 0)}`,
              })
            case 'notice-cap': {
              let tomorrow = votingTomorrow(await current(), pragueDate(at))
              let message = inviteCapText(result.recipients, result.remaining, tomorrow)
              return refuse({ formCallout: { message, tone: 'warning' } }, 429)
            }
            case 'invited':
              break
          }

          let { failed, sent } = await sendInvitations(
            { email: user.email, name: user.displayName },
            noticeMeetingOf(await current()),
            result.invitations,
          )
          flashToast(context, invitedToast(sent, failed.length, result.skipped))
          return redirect(routes.meetings.show.href({ key }), 303)
        },
      },

      vote: {
        async handler(context) {
          let found = await viewerFor(context, context.params.key)
          if (found instanceof Response) return found
          if (found.viewer === null) return new Response('Forbidden', { status: 403 })
          let { invitee, meeting, viewer } = found

          let data = context.get(FormData)
          let ballot = readBallot(
            data,
            meeting.slots.map((slot) => slot.id),
          )
          let name = viewer.kind === 'guest' ? checkGuestName(data.get('name')) : null
          if (!ballot.ok || (name !== null && !name.ok)) {
            let refusedViewer: Viewer =
              viewer.kind === 'guest' && name !== null
                ? {
                    ...viewer,
                    name: name.value,
                    nameError: name.ok ? undefined : name.error,
                  }
                : viewer
            return renderMeeting(
              context,
              { ...found, viewer: refusedViewer },
              { choices: ballot.choices, missing: ballot.ok ? new Set() : ballot.missing },
              { status: 400 },
              undefined,
              true,
            )
          }

          let result = await meetings.vote({
            at: now(),
            choices: ballot.choices,
            inviteeId: invitee.id,
            key: meeting.key,
            name: name?.ok === true ? name.value : undefined,
          })
          if (result !== 'saved') {
            /* The meeting changed or stopped voting while the page stood: drawn again as it is
               now, or refused if the voter is no longer invited. */
            let current = await viewerFor(context, meeting.key)
            if (current instanceof Response) return current
            if (current.viewer === null) return new Response('Forbidden', { status: 403 })
            return renderMeeting(context, current, undefined, { status: 409 })
          }

          let message =
            invitee.votedAt === null
              ? votedMessage(meeting.deadline)
              : changedMessage(meeting.deadline)
          flashToast(context, { message, tone: 'neutral' })
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        },
      },

      editVote: {
        async handler(context) {
          let found = await viewerFor(context, context.params.key)
          if (found instanceof Response) return found
          let back = redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
          if (found.viewer === null) return back
          let { meeting, viewer } = found
          let isOrganiser = viewer.kind === 'domain' && viewer.user.email === meeting.organiser
          if (!isOrganiser || meeting.state !== 'voting') return back
          return renderMeeting(context, found, undefined, undefined, undefined, true)
        },
      },

      openLink: {
        async handler(context) {
          let meeting = await meetingAt(context.params.key)
          if (meeting === null) return new Response('Not Found', { status: 404 })
          let at = now()
          /* A confirmation link's first opening records its vote (`17f`); every opening after
             it is an ordinary personal link. */
          let confirmation = await guestLinks.confirm({
            at,
            domain,
            meeting,
            token: context.params.token,
          })
          switch (confirmation.status) {
            case 'dates-gone':
            case 'recorded':
            case 'vote-stands':
              if (confirmation.kind === 'domain') {
                return domainArrival(context, meeting, confirmation.email, confirmation.status)
              }
              flashToast(context, ARRIVAL_TOASTS[confirmation.status])
              break
            case 'domain-again':
              return domainArrival(context, meeting, confirmation.email, null)
            case 'refused':
              return sharedEnded(context, confirmation.ended, meeting.title, true)
            case 'replaced':
              return endedLink(context, { reason: 'revoked' }, meeting.title)
            case 'none':
              break
          }
          let access = await guestLinks.resolve(meeting, context.params.token, at)
          switch (access.status) {
            case 'open': {
              let response = redirect(routes.meetings.show.href({ key: meeting.key }), 303)
              response.headers.set('Cache-Control', 'no-store')
              response.headers.append(
                'Set-Cookie',
                await guestCookie.serialize(meeting.key, context.params.token, access.endsAt, at),
              )
              return response
            }
            case 'revoked':
              return endedLink(context, { reason: 'revoked' }, meeting.title)
            case 'ended':
              return endedLink(context, access.ending, meeting.title)
            case 'unknown': {
              /* `10c`'s choice card is the one that offers a new link, so a wrong link goes
                 there, and the token leaves the address all the same. */
              let response = redirect(routes.meetings.show.href({ key: meeting.key }), 303)
              response.headers.set('Cache-Control', 'no-store')
              return response
            }
          }
        },
      },

      requestLink: {
        async handler(context) {
          let meeting = await meetingAt(context.params.key)
          if (meeting === null) return new Response('Not Found', { status: 404 })
          let typed = String(context.get(FormData).get('email') ?? '')
          let email = normalizeAddress(typed)
          if (email === '') {
            return renderChoice(
              context,
              meeting.key,
              { email: typed, error: LINK_EMAIL_MESSAGES.missing },
              { status: 400 },
            )
          }
          if (!isAddressShaped(email)) {
            return renderChoice(
              context,
              meeting.key,
              { email: typed, error: LINK_EMAIL_MESSAGES.invalid },
              { status: 400 },
            )
          }

          /* Both limits count every well-formed address, invited or not, so neither the card
             nor the limit's sentence tells who is invited. A counted request older than the
             longest window counts for nothing, swept by every request, refused or not. */
          let at = now()
          await limits.sweep(at.subtract(LINK_CLIENT_LIMIT.window))
          let checks: [kind: 'link-address' | 'link-client', key: string, limit: Limit][] = [
            ['link-address', limitKey(limitSecret, `${meeting.key}:${email}`), LINK_ADDRESS_LIMIT],
            [
              'link-client',
              limitKey(limitSecret, clientAddress(context.request, environment)),
              LINK_CLIENT_LIMIT,
            ],
          ]
          for (let [kind, key, limit] of checks) {
            if (await limits.reserve(kind, key, limit, at)) continue
            let free = await limits.nextFreeAt(kind, key, limit, at)
            let minutes = Math.max(1, Math.ceil(free.since(at).total({ unit: 'minutes' })))
            return renderChoice(
              context,
              meeting.key,
              {
                email: typed,
                refusal:
                  kind === 'link-address'
                    ? linkLimitMessage(minutes)
                    : linkClientLimitMessage(minutes),
              },
              { status: 429 },
            )
          }
          let result = await guestLinks.replace({ at, email, meeting })
          if (result.status === 'replaced') {
            let organiserName = await organiserNameOf(meeting)
            let notice: LinkAgain = {
              idempotencyKey: `${meeting.key}:link-again:${result.noticeId}`,
              isGuest: true,
              kind: 'link-again',
              link: guestLink(origin, meeting.key, result.token),
              meeting: noticeMeetingOf(meeting),
              organiser: { email: meeting.organiser, name: organiserName },
              to: email,
            }
            /* Not awaited: an invited address must not answer slower than a stranger's. A deploy
               that closes the database mid-send may leave the notice pending, reported as failed. */
            void sendNotice(notice)
              .then(async (sent) => {
                await notices.mark(result.noticeId, sent.ok ? 'sent' : 'failed')
                if (sent.ok) return
                /* The meeting and the failure only: never an address or a link. */
                reportError(
                  new Error(`Link again of meeting ${meeting.key} not sent: ${sent.reason}`),
                  'mail',
                )
              })
              .catch(() => {
                reportError(new Error(`Link again of meeting ${meeting.key} failed`), 'mail')
              })
          }

          let session = context.get(Session) as Session
          session.flash(LINK_SENT_SESSION_KEY, { email, meetingKey: meeting.key })
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        },
      },

      sharedForm: {
        async handler(context) {
          let meeting = await meetingAt(context.params.key)
          if (meeting === null) return new Response('Not Found', { status: 404 })
          let back = routes.meetings.show.href({ key: meeting.key })
          let toMeeting = () => {
            let response = redirect(back, 303)
            for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
            return response
          }

          /* Whoever the meeting already lets in goes to it, whatever the link: an invitee who
             holds a cut-off link reaches the meeting (`17g`). */
          let presence = await whoIsAt(context, meeting)
          if (presence.kind === 'invitee') return toMeeting()

          /* A meeting cookie whose link no longer holds counts for nothing here, and goes, so a
             member who opened a guest's link once still joins. */
          let user = presence.kind === 'nobody' ? null : presence.user
          let forgotten =
            presence.kind === 'ended-cookie' ? await guestCookie.forget(meeting.key) : null
          let shared = (response: Response) => {
            for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
            if (forgotten !== null) response.headers.append('Set-Cookie', forgotten)
            return response
          }

          /* An unknown or cut-off key is the meeting's address without access: `10c`. */
          let found = await openLinks.find(meeting.key, context.params.token)
          if (found === null) return shared(toMeeting())
          if (found.status !== 'open') {
            return shared(sharedEnded(context, { reason: found.status }, meeting.title))
          }

          let votingEnd = votingEndOf(meeting, meeting.state, now())
          if (votingEnd !== null) return shared(sharedEnded(context, votingEnd, meeting.title))

          if (user !== null) {
            let result = await openLinks.join({
              at: now(),
              email: user.email,
              key: context.params.token,
              meetingKey: meeting.key,
              name: user.displayName,
            })
            switch (result) {
              case 'joined':
                flashToast(context, { message: OPEN_LINK_MESSAGES.joined, tone: 'neutral' })
                return shared(toMeeting())
              case 'invited':
                return shared(toMeeting())
              case 'full':
                return shared(sharedEnded(context, { reason: 'full' }, meeting.title))
              case 'closed':
                /* The link or the voting ended while this request ran: its card, from the
                   state as it is now. */
                return shared(redirect(routes.meetings.sharedForm.href(context.params), 303))
            }
          }

          /* After a send, once: `17e`'s card, or the form filled again for another address. */
          let view = takeOpenVoteView(context)
          let vote = view === null ? null : openVoteOf(context, meeting.key)
          let linkKey = context.params.token
          if (vote !== null && view === 'sent') {
            return shared(renderSent(context, meeting, linkKey, vote.email))
          }
          if (meeting.invitees.length >= MAX_INVITEES) {
            return shared(sharedEnded(context, { reason: 'full' }, meeting.title))
          }
          if (vote !== null && view === 'edit') {
            let row =
              vote.pendingId === null ? null : await pendingVotes.find(vote.pendingId, meeting.key)
            return shared(
              await renderVisitor(context, meeting, linkKey, {
                choices: row?.choices,
                email: vote.email,
                isEditingEmail: true,
                name: row?.name,
              }),
            )
          }
          /* Opening the chat's link again draws the form empty (`17e`): a pending vote is
             nobody's, not even this browser's, and a send from it replaces only a row for the
             same address. */
          let kept = openVoteOf(context, meeting.key)
          if (kept?.isEditing === true) {
            ;(context.get(Session) as Session).set(OPEN_VOTE_SESSION_KEY, {
              ...kept,
              isEditing: false,
            })
          }
          let isOffDomain = context.url.searchParams.get('error') === 'domain'
          return shared(
            await renderVisitor(
              context,
              meeting,
              linkKey,
              isOffDomain ? { refusal: domainRefusal(domain) } : {},
            ),
          )
        },
      },

      sharedSend: {
        async handler(context) {
          let meeting = await meetingAt(context.params.key)
          if (meeting === null) return new Response('Not Found', { status: 404 })
          let linkKey = context.params.token
          let toForm = () => {
            let response = redirect(routes.meetings.sharedForm.href(context.params), 303)
            for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
            return response
          }
          /* The form is for a visitor alone: whoever the meeting lets in, or somebody signed in,
             goes to the link's page, which opens or joins the meeting. */
          let presence = await whoIsAt(context, meeting)
          if (presence.kind === 'invitee' || presence.kind === 'outsider') return toForm()
          if (presence.kind === 'ended-cookie' && presence.user !== null) return toForm()
          if ((await openLinks.find(meeting.key, linkKey)) === null) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }

          let data = context.get(FormData)
          let at = now()
          let intent = data.get('intent')

          if (intent === 'edit') {
            let vote = openVoteOf(context, meeting.key)
            if (vote !== null) keepOpenVote(context, { ...vote, isEditing: true }, 'edit')
            return toForm()
          }

          if (intent === 'resend') {
            let vote = openVoteOf(context, meeting.key)
            if (vote === null) return toForm()
            if (vote.pendingId === null) {
              /* The honeypot's send: answered as sent, as the first was. */
              flashToast(context, { message: VISITOR_MESSAGES.resent, tone: 'neutral' })
              keepOpenVote(context, vote, 'sent')
              return toForm()
            }
            let refusal = await clientRefusal(context, at)
            if (refusal !== null) {
              return renderSent(context, meeting, linkKey, vote.email, refusal, 429)
            }
            let result = await pendingVotes.resend({ at, id: vote.pendingId, meeting })
            if (result === null) return toForm()
            if (result.status === 'sent') {
              await sendConfirmation(meeting, vote.email, result)
              flashToast(context, { message: VISITOR_MESSAGES.resent, tone: 'neutral' })
              keepOpenVote(context, { ...vote, pendingId: result.pendingId }, 'sent')
              return toForm()
            }
            if (result.status === 'address-limit') {
              return renderSent(
                context,
                meeting,
                linkKey,
                vote.email,
                refusalOf(meeting, result, at),
                429,
              )
            }
            let row = await pendingVotes.find(vote.pendingId, meeting.key)
            return renderVisitor(
              context,
              meeting,
              linkKey,
              {
                choices: row?.choices,
                email: vote.email,
                name: row?.name,
                refusal: refusalOf(meeting, result, at),
              },
              result.status === 'meeting-limit' ? 429 : 409,
            )
          }

          /* The honeypot first: a bot's send is answered as sent and changes nothing. */
          let typedEmail = String(data.get('email') ?? '')
          if (!isPersonsSend(data, VISITOR_FORM_PURPOSE, formSecrets, at)) {
            keepOpenVote(
              context,
              {
                email: normalizeAddress(typedEmail),
                isEditing: false,
                meetingKey: meeting.key,
                pendingId: null,
              },
              'sent',
            )
            return toForm()
          }

          let ballot = readBallot(
            data,
            meeting.slots.map((slot) => slot.id),
          )
          let name = checkGuestName(data.get('name'))
          let email = checkVisitorEmail(data.get('email'))
          let typed = {
            choices: ballot.choices,
            email: typedEmail,
            name: name.value,
          }
          if (!ballot.ok || !name.ok || !email.ok) {
            return renderVisitor(
              context,
              meeting,
              linkKey,
              {
                ...typed,
                emailError: email.ok ? undefined : email.error,
                missing: ballot.ok ? undefined : ballot.missing,
                nameError: name.ok
                  ? undefined
                  : name.value.trim() === ''
                    ? VISITOR_MESSAGES.nameMissing
                    : name.error,
              },
              400,
            )
          }

          let refusal = await clientRefusal(context, at)
          if (refusal !== null) {
            return renderVisitor(context, meeting, linkKey, { ...typed, refusal }, 429)
          }
          let previous = openVoteOf(context, meeting.key)
          let result = await pendingVotes.submit({
            at,
            ballot: { choices: ballot.choices, email: email.value, name: name.value },
            linkKey,
            meeting,
            /* _Zadat jinou adresu_ replaces the row it went back from (`17e`). */
            replacing: previous?.isEditing === true ? (previous.pendingId ?? undefined) : undefined,
          })
          if (result.status !== 'sent') {
            return renderVisitor(
              context,
              meeting,
              linkKey,
              { ...typed, refusal: refusalOf(meeting, result, at) },
              result.status === 'ended' ? 409 : 429,
            )
          }
          await sendConfirmation(meeting, email.value, result)
          keepOpenVote(
            context,
            {
              email: email.value,
              isEditing: false,
              meetingKey: meeting.key,
              pendingId: result.pendingId,
            },
            'sent',
          )
          return toForm()
        },
      },

      askSharedOn: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (meeting.state !== 'voting' || meeting.openLink !== null) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, {
            areVotesVisible: meeting.areVotesVisible,
            hasVotes: meeting.invitees.some((each) => each.votedAt !== null),
            kind: 'on',
          })
        },
      },

      sharedOn: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (meeting.state !== 'voting') {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          /* The dialog offers the votes' choice only while they are visible (`17a`). */
          let data = context.get(FormData)
          let result = await openLinks.open({
            areVotesVisible: meeting.areVotesVisible ? data.has(FIELDS.areVotesVisible) : undefined,
            at: now(),
            meetingKey: meeting.key,
          })
          return backToMeeting(
            context,
            meeting.key,
            OPEN_LINK_MESSAGES.on,
            result.status === 'opened',
          )
        },
      },

      askSharedNew: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (meeting.state !== 'voting' || meeting.openLink === null) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, {
            kind: 'new',
            replacing: meeting.openLink.id,
          })
        },
      },

      sharedNew: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (meeting.state !== 'voting') {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          let result = await openLinks.reissue({
            at: now(),
            meetingKey: meeting.key,
            replacing: replacingOf(context.get(FormData)),
          })
          return afterChange(context, meeting.key, result, OPEN_LINK_MESSAGES.reissued, true)
        },
      },

      askSharedOff: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (meeting.state !== 'voting' || meeting.openLink === null) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, {
            kind: 'off',
            replacing: meeting.openLink.id,
          })
        },
      },

      sharedOff: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (meeting.state !== 'voting') {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          let result = await openLinks.turnOff({
            at: now(),
            meetingKey: meeting.key,
            replacing: replacingOf(context.get(FormData)),
          })
          return afterChange(context, meeting.key, result, OPEN_LINK_MESSAGES.off, false)
        },
      },

      remind: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting, organiserName } = found
          let back = redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          let result = await meetings.remind({ at: now(), key: meeting.key })
          switch (result.status) {
            case 'nobody':
              flashToast(context, { message: REMIND_MESSAGES.nobody, tone: 'neutral' })
              return back
            case 'not-voting':
              flashToast(context, { message: REMIND_MESSAGES.notVoting, tone: 'error' })
              return back
            case 'notice-cap':
              flashToast(context, {
                message: reminderCapSentence(
                  result.recipients,
                  result.remaining,
                  meeting.deadline,
                  pragueDate(now()),
                ),
                tone: 'error',
              })
              return back
            case 'too-soon':
              flashToast(context, {
                message: remindedAtSentence(result.lastAt, meeting.deadline, true),
                tone: 'error',
              })
              return back
            case 'written':
              break
          }

          let organiser = { email: meeting.organiser, name: organiserName }
          let carried = noticeMeetingOf(meeting)
          let { failed, sent } = await deliver(
            meeting.key,
            'Reminder',
            result.reminders,
            (reminder, link) => ({
              idempotencyKey: `${meeting.key}:reminder:${reminder.noticeId}`,
              isGuest: reminder.isGuest,
              kind: 'reminder',
              link,
              meeting: carried,
              organiser,
              to: reminder.email,
            }),
          )
          flashToast(
            context,
            failed.length > 0
              ? { message: partlyRemindedMessage(sent, failed.length), tone: 'error' }
              : { message: remindedMessage(sent), tone: 'neutral' },
          )
          return back
        },
      },

      askExtend: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          let today = pragueDate(now())
          let lastDay = lastExtensionDay(meeting.slots, today)
          if (meeting.state !== 'pick' || lastDay === null) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, {
            kind: 'extend',
            lastDay,
            today,
            value: '',
          })
        },
      },

      extend: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          let at = now()
          let today = pragueDate(at)
          let lastDay = lastExtensionDay(meeting.slots, today)
          if (meeting.state === 'pick' && lastDay === null) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          if (meeting.state !== 'pick' || lastDay === null) return extendRefused(context, meeting)
          let value = context.get(FormData).get(FIELDS.deadline)
          let checked = checkExtension(typeof value === 'string' ? value : '', meeting.slots, today)
          if (!checked.ok) {
            return renderMeeting(
              context,
              found,
              undefined,
              { status: 400 },
              {
                error: checked.error,
                kind: 'extend',
                lastDay,
                today,
                value: typeof value === 'string' ? value : '',
              },
            )
          }
          let result = await meetings.extend({ at, deadline: checked.deadline, key: meeting.key })
          if (result !== 'extended') {
            let current = await meetings.find(meeting.key, at)
            return extendRefused(context, current ?? meeting)
          }
          flashToast(context, {
            message: tied`Hlasování je prodloužené do ${untilDay(checked.deadline)}.`,
            tone: 'neutral',
          })
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        },
      },

      askCancel: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          if (!canCancel(meeting.state)) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, cancelQuestion(meeting))
        },
      },

      cancel: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting, organiserName } = found
          let { key } = meeting
          let at = now()
          if (!canCancel(meeting.state)) return cancelRefused(context, meeting, at)

          /* Under 500, or the browser's runtime drops the page and its sentence with it. */
          let refuse = (isCalendarAnswering: boolean) =>
            renderMeeting(
              context,
              found,
              undefined,
              { status: 409 },
              cancelQuestion(meeting, cancellingWaitsText(isCalendarAnswering)),
            )
          /* An attempt to confirm may still make its event, which would outlive the meeting. */
          let settlement = await confirmation.settle(key, at)
          if (settlement.status === 'waiting') return refuse(settlement.isCalendarAnswering)
          let dropping = settlement.status === 'clear' ? settlement.dropping : null
          let result = await meetings.cancel({ at, dropping, key })
          if (result.status === 'confirming') return refuse(true)
          let current = (await meetings.find(key, at)) ?? meeting
          if (result.status === 'not-open') return cancelRefused(context, current, at)

          let organiser = { email: meeting.organiser, name: organiserName }
          let { cancellations } = result
          let { failed, sent } = await sendCancellations(current, organiser, cancellations, at)
          flashUnreached(context, key, { about: 'cancellation', noticeIds: failed })
          flashToast(context, {
            detail: sent > 0 ? cancellationsSentText(sent) : undefined,
            message: CANCEL_TEXT.done,
            tone: 'neutral',
          })
          return redirect(routes.meetings.show.href({ key }), 303)
        },
      },

      askConfirm: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let question = confirmQuestion(found.meeting, context.params.slot, now())
          if (question === null) {
            let { slots, state } = found.meeting
            /* _Vybrat_ on a page older than an edit that removed its date. */
            if (
              (state === 'voting' || state === 'pick') &&
              !slots.some((slot) => String(slot.id) === context.params.slot)
            ) {
              return confirmRefused(context, found.meeting, context.params.slot)
            }
            return redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, question)
        },
      },

      confirm: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          let at = now()
          let question = confirmQuestion(meeting, context.params.slot, at)
          if (question === null) return confirmRefused(context, meeting, context.params.slot)
          let hasMeet = context.get(FormData).get(MEET_FIELD) === 'on'
          let result = await confirmation.confirm({
            at,
            hasMeet,
            key: meeting.key,
            slotId: question.slotId,
          })
          if (result.status === 'confirmed') {
            /* An earlier attempt's event, found now, confirms the date that attempt asked for. */
            let isAsked = result.startsAt.equals(question.startsAt)
            flashToast(context, {
              message: isAsked ? CONFIRM_MESSAGES.confirmed : CONFIRM_MESSAGES.already,
              tone: 'neutral',
            })
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          let error = confirmError(result)
          if (error === null) {
            let current = await meetings.find(meeting.key, now())
            return confirmRefused(context, current ?? meeting, context.params.slot)
          }
          /* Under 500, or the browser's runtime drops the page and its sentence with it. */
          return renderMeeting(
            context,
            found,
            undefined,
            { status: result.status === 'in-flight' ? 409 : 400 },
            { ...question, error, hasMeet },
          )
        },
      },

      askRemoveInvitee: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          let removable = joinedAt(meeting, context.params.id)
          if (meeting.state !== 'voting' || removable === undefined) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return renderMeeting(context, found, undefined, undefined, {
            email: removable.email,
            inviteeId: removable.id,
            kind: 'remove',
            name: removable.name,
          })
        },
      },

      removeInvitee: {
        async handler(context) {
          let found = await organisedAt(context, context.params.key)
          if (found instanceof Response) return found
          let { meeting } = found
          let removable = joinedAt(meeting, context.params.id)
          if (removable === undefined) {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          let result = await meetings.removeJoined({
            at: now(),
            inviteeId: removable.id,
            key: meeting.key,
          })
          if (result !== 'removed') {
            return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          }
          return backToMeeting(
            context,
            meeting.key,
            removedMessage(removable.name ?? removable.email),
          )
        },
      },
    },
  })
}

import { randomBytes } from 'node:crypto'
import { Auth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import { isPersonsSend } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import { canOrganise } from '../../auth/organiser.server.ts'
import type { Calendar } from '../../calendar/calendar.server.ts'
import { type ConfirmResult, createDateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { CalendarEventStore } from '../../data/calendar-events.server.ts'
import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { Limit, LimitStore } from '../../data/limits.server.ts'
import type {
  EditResult,
  Meeting,
  MeetingInvitee,
  MeetingStore,
  NewInvitee,
} from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { OpenLinkStore } from '../../data/open-links.server.ts'
import {
  CONFIRMATION_CLIENT_LIMIT,
  type PendingVoteStore,
  type SubmitResult,
} from '../../data/pending-votes.server.ts'
import type { UserStore } from '../../data/users.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import {
  editableOf,
  type EditFormErrors,
  type EditFormValues,
  hasRewrittenDate,
  readEditForm,
  redrawnForm,
  storedForm,
  unsavedTexts,
} from '../../domain/meeting-edit.ts'
import {
  checkAsked,
  checkMeetingForm,
  FIELDS,
  type InviteeValues,
  type MeetingFormErrors,
  type MeetingFormValues,
  MESSAGES,
  readInvitees,
  withTypedAsChips,
} from '../../domain/meeting-form.ts'
import { canConfirm } from '../../domain/meeting-state.ts'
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
import { votingEndOf } from '../../domain/shared-link-end.ts'
import { now, pragueDate, shortDay, stamp, untilDay, wallTime } from '../../domain/time.ts'
import { readBallot } from '../../domain/votes.ts'
import { checkExtension, lastExtensionDay, votingTomorrow } from '../../domain/voting-extension.ts'
import { type Environment, sessionSecrets } from '../../environment.server.ts'
import type { LinkAgain, SendNotice, VoteConfirmation } from '../../mail/send-notice.server.ts'
import { guestLink } from '../../meetings/links.ts'
import {
  hasSignInExpired,
  type SignedInUser,
  signInRedirect,
} from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast, type PageToast, takeToast } from '../../ui/toast.server.ts'
import { domainRefusal } from '../sign-in-page.tsx'
import { createReadCalendar } from './calendar-reading.ts'
import { createCancelActions } from './cancel-meeting.ts'
import { type ConfirmQuestion, MEET_FIELD } from './confirm-dialog.tsx'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { type EditCallout, EditMeetingPage } from './edit-meeting-page.tsx'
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
import { createEmailSending } from './email-sending.ts'
import { LinkSentPage, sharedEndSentence } from './guest-card-page.tsx'
import { LINK_EMAIL_MESSAGES, linkClientLimitMessage, linkLimitMessage } from './guest-link-text.ts'
import { checkGuestName } from './guest-name.ts'
import {
  groupRefusedMessage,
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
import { limitKey, limitSecretOf } from './limit-key.ts'
import { LINK_SENT_SESSION_KEY, takeLinkSent } from './link-sent.ts'
import { createMeetingAccess } from './meeting-access.tsx'
import type { Viewer } from './meeting-page.tsx'
import { emptyMeetingForm, type FormCallout, NewMeetingPage } from './new-meeting-page.tsx'
import {
  CREATED_MESSAGE,
  GROUPS_UNAVAILABLE_MESSAGE,
  MEETING_CAP_MESSAGE,
  noticeCapMessage,
} from './new-meeting-text.ts'
import { noticeMeetingOf } from './notice-meeting.ts'
import { afterChange, backToMeeting, replacingOf } from './open-link-change.ts'
import { flashOpenLinkFresh } from './open-link-fresh.ts'
import { OPEN_LINK_MESSAGES, removedMessage } from './open-link-text.ts'
import { keepOpenVote, OPEN_VOTE_SESSION_KEY, openVoteOf, takeOpenVoteView } from './open-vote.ts'
import { createOrganiserNameOf } from './organiser-name.ts'
import type { PageContext } from './page-context.ts'
import {
  partlyRemindedMessage,
  REMIND_MESSAGES,
  remindedAtSentence,
  remindedMessage,
  reminderCapSentence,
} from './reminder-text.ts'
import { createRenderChoice } from './render-choice.tsx'
import { createRenderMeeting } from './render-meeting.tsx'
import { renderSent } from './render-sent.tsx'
import { createRenderVisitor, VISITOR_FORM_PURPOSE } from './render-visitor.tsx'
import { requireOrganiser } from './require-organiser.ts'
import { createInviteeResolver, type ListedGroups } from './resolve-invitees.server.ts'
import { sharedEnded } from './shared-ended.tsx'
import { sharedHeaders } from './shared-headers.ts'
import { flashUnreached } from './unreached.ts'
import { UnsavedEditPage } from './unsaved-edit-page.tsx'
import { VISITOR_MESSAGES } from './visitor-text.ts'
import { ARRIVAL_TOASTS, VOTE_CONFIRMED_SESSION_KEY } from './vote-arrival.ts'
import { changedMessage, votedMessage } from './vote-text.ts'
import { canExtend, createWhileVoting } from './while-voting.ts'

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

/** _Poslat odkaz znovu_ once per 5 minutes for each typed address, invited or not (`10c`). */
export const LINK_ADDRESS_LIMIT: Limit = { cap: 1, window: Temporal.Duration.from({ minutes: 5 }) }

/** And at most 20 an hour from one client, whatever the addresses (`security.md`). */
export const LINK_CLIENT_LIMIT: Limit = { cap: 20, window: Temporal.Duration.from({ hours: 1 }) }

/** The longest address a mail server accepts in a path (RFC 5321). */
const MAX_EMAIL = 254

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
  let limitSecret = limitSecretOf(formSecrets)

  let inviteeResolver = createInviteeResolver({ directory, domain, invitableGroups })
  let organiserNameOf = createOrganiserNameOf({ users })
  let { endedLink, meetingAt, organisedAt, viewerFor, whoIsAt } = createMeetingAccess({
    guestCookie,
    guestLinks,
    meetings,
    organiserNameOf,
  })
  let readCalendar = createReadCalendar({ confirmation, meetings })
  let { pastVoting, votingOrganisedAt } = createWhileVoting({
    confirmation,
    meetings,
    organisedAt,
    readCalendar,
  })
  let { deliver, sendInvitations } = createEmailSending({
    notices,
    origin,
    reportError,
    sendNotice,
  })
  let renderMeeting = createRenderMeeting({ meetings, notices, origin })
  let renderVisitor = createRenderVisitor({ domain, formSecrets, organiserNameOf })
  let renderChoice = createRenderChoice({ domain })

  let { askCancel, cancel } = createCancelActions({
    confirmation,
    deliver,
    meetings,
    organisedAt,
    renderMeeting,
  })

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

      askCancel,
      cancel,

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

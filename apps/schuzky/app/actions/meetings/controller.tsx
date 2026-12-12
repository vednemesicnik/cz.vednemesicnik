import { Auth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import { isPersonsSend } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import type { Calendar } from '../../calendar/calendar.server.ts'
import { createDateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { CalendarEventStore } from '../../data/calendar-events.server.ts'
import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { Limit, LimitStore } from '../../data/limits.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { OpenLinkStore } from '../../data/open-links.server.ts'
import {
  CONFIRMATION_CLIENT_LIMIT,
  type PendingVoteStore,
  type SubmitResult,
} from '../../data/pending-votes.server.ts'
import type { UserStore } from '../../data/users.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import { isAddressShaped, MAX_INVITEES, normalizeAddress } from '../../domain/public/invitees.ts'
import { votingEndOf } from '../../domain/shared-link-end.ts'
import { now, stamp } from '../../domain/time.ts'
import { readBallot } from '../../domain/votes.ts'
import { type Environment, sessionSecrets } from '../../environment.server.ts'
import type { LinkAgain, SendNotice, VoteConfirmation } from '../../mail/send-notice.server.ts'
import { guestLink } from '../../meetings/links.ts'
import {
  hasSignInExpired,
  type SignedInUser,
  signInRedirect,
} from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.server.ts'
import { domainRefusal } from '../sign-in-page.tsx'
import { createReadCalendar } from './calendar-reading.ts'
import { createCancelActions } from './cancel-meeting.ts'
import { createConfirmActions } from './confirm-date.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { createEditActions } from './edit-meeting.tsx'
import { createEmailSending } from './email-sending.ts'
import { createExtendActions } from './extend-voting.ts'
import { LinkSentPage, sharedEndSentence } from './guest-card-page.tsx'
import { LINK_EMAIL_MESSAGES, linkClientLimitMessage, linkLimitMessage } from './guest-link-text.ts'
import { checkGuestName } from './guest-name.ts'
import { createInviteActions } from './invite-people.tsx'
import { limitKey, limitSecretOf } from './limit-key.ts'
import { LINK_SENT_SESSION_KEY, takeLinkSent } from './link-sent.ts'
import { createMeetingAccess } from './meeting-access.tsx'
import type { Viewer } from './meeting-page.tsx'
import { createNewMeetingActions } from './new-meeting.tsx'
import { noticeMeetingOf } from './notice-meeting.ts'
import { OPEN_LINK_MESSAGES } from './open-link-text.ts'
import { keepOpenVote, OPEN_VOTE_SESSION_KEY, openVoteOf, takeOpenVoteView } from './open-vote.ts'
import { createOrganiserNameOf } from './organiser-name.ts'
import type { PageContext } from './page-context.ts'
import { createRemindAction } from './remind.ts'
import { createRemoveInviteeActions } from './remove-invitee.ts'
import { createRenderChoice } from './render-choice.tsx'
import { createRenderMeeting } from './render-meeting.tsx'
import { renderSent } from './render-sent.tsx'
import { createRenderVisitor, VISITOR_FORM_PURPOSE } from './render-visitor.tsx'
import { createRenewOpenLinkActions } from './renew-open-link.ts'
import { createInviteeResolver } from './resolve-invitees.server.ts'
import { createDirectoryAction } from './search-directory.ts'
import { sharedEnded } from './shared-ended.tsx'
import { sharedHeaders } from './shared-headers.ts'
import { createTurnOffOpenLinkActions } from './turn-off-open-link.ts'
import { createTurnOnOpenLinkActions } from './turn-on-open-link.ts'
import { VISITOR_MESSAGES } from './visitor-text.ts'
import { ARRIVAL_TOASTS, VOTE_CONFIRMED_SESSION_KEY } from './vote-arrival.ts'
import { changedMessage, votedMessage } from './vote-text.ts'
import { createWhileVoting } from './while-voting.ts'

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

  let newMeeting = createNewMeetingActions({ domain, inviteeResolver, meetings, sendInvitations })
  let { edit, saveEdit } = createEditActions({
    confirmation,
    deliver,
    meetings,
    organisedAt,
    pastVoting,
    votingOrganisedAt,
  })
  let { invite, sendInvite } = createInviteActions({
    confirmation,
    domain,
    inviteeResolver,
    meetings,
    organisedAt,
    pastVoting,
    sendInvitations,
    votingOrganisedAt,
  })
  let { askSharedOn, sharedOn } = createTurnOnOpenLinkActions({
    openLinks,
    organisedAt,
    renderMeeting,
  })
  let { askSharedNew, sharedNew } = createRenewOpenLinkActions({
    openLinks,
    organisedAt,
    renderMeeting,
  })
  let { askSharedOff, sharedOff } = createTurnOffOpenLinkActions({
    openLinks,
    organisedAt,
    renderMeeting,
  })
  let { askExtend, extend } = createExtendActions({ meetings, organisedAt, renderMeeting })
  let { askConfirm, confirm } = createConfirmActions({
    confirmation,
    meetings,
    organisedAt,
    renderMeeting,
  })
  let { askRemoveInvitee, removeInvitee } = createRemoveInviteeActions({
    meetings,
    organisedAt,
    renderMeeting,
  })

  return createController(routes.meetings, {
    actions: {
      new: newMeeting.new,
      directory: createDirectoryAction({ directory, invitableGroups }),
      create: newMeeting.create,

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

      edit,
      saveEdit,
      invite,
      sendInvite,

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

      askSharedOn,
      sharedOn,
      askSharedNew,
      sharedNew,
      askSharedOff,
      sharedOff,
      remind: createRemindAction({ deliver, meetings, organisedAt }),
      askExtend,
      extend,
      askCancel,
      cancel,
      askConfirm,
      confirm,
      askRemoveInvitee,
      removeInvitee,
    },
  })
}

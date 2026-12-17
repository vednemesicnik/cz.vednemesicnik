import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import { isPersonsSend } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { LimitStore } from '../../data/limits.server.ts'
import type { Meeting } from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { OpenLinkStore } from '../../data/open-links.server.ts'
import {
  CONFIRMATION_CLIENT_LIMIT,
  type PendingVoteStore,
  type SubmitResult,
} from '../../data/pending-votes.server.ts'
import { isAddressShaped, normalizeAddress } from '../../domain/public/invitees.ts'
import { now } from '../../domain/time.ts'
import { readBallot } from '../../domain/votes.ts'
import type { Environment, sessionSecrets } from '../../environment.server.ts'
import type { SendNotice, VoteConfirmation } from '../../mail/send-notice.server.ts'
import { guestLink } from '../../meetings/links.ts'
import { routes } from '../../routes.ts'
import { sharedEndSentence } from './guest-card-page.tsx'
import { linkClientLimitMessage, linkLimitMessage } from './guest-link-text.ts'
import { checkGuestName } from './guest-name.ts'
import { limitKey } from './limit-key.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { noticeKey } from '../../mail/notice-key.ts'
import { noticeMeetingOf } from '../../mail/notice-meeting.ts'
import { keepOpenVote, openVoteOf } from './open-vote.ts'
import type { OrganiserNameOf } from '../../mail/organiser-name.ts'
import type { PageContext } from './page-context.ts'
import { renderSent } from './render-sent.tsx'
import { type RenderVisitor, VISITOR_FORM_PURPOSE } from './render-visitor.tsx'
import { sharedHeaders } from './shared-headers.ts'
import { VISITOR_MESSAGES } from './visitor-text.ts'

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

/** What the open link's form and the card after it send (`17c`, `17e`), by `intent`. */
export function createSharedSendAction({
  environment,
  formSecrets,
  limits,
  limitSecret,
  meetingAt,
  notices,
  openLinks,
  organiserNameOf,
  origin,
  pendingVotes,
  renderVisitor,
  reportError,
  sendNotice,
  whoIsAt,
}: {
  /** Which client a request comes from, for the limit per IP address. */
  environment: Environment
  formSecrets: ReturnType<typeof sessionSecrets>
  limits: LimitStore
  limitSecret: Buffer
  meetingAt: MeetingAccess['meetingAt']
  notices: Pick<NoticeStore, 'mark'>
  openLinks: Pick<OpenLinkStore, 'find'>
  organiserNameOf: OrganiserNameOf
  /** Where the app is reached, which the link in the e-mail starts with. */
  origin: string
  pendingVotes: Pick<PendingVoteStore, 'find' | 'resend' | 'submit'>
  renderVisitor: RenderVisitor
  reportError: ReportError
  sendNotice: SendNotice
  whoIsAt: MeetingAccess['whoIsAt']
}) {
  /** The open link's limit per client IP; the refusal's sentence, or `null` when it holds. */
  async function clientRefusal(
    context: PageContext & { request: Request },
    at: Temporal.Instant,
  ): Promise<string | null> {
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
      idempotencyKey: noticeKey(meeting.key, 'vote-confirmation', sent.noticeId),
      kind: 'vote-confirmation',
      link: guestLink(origin, meeting.key, sent.token),
      meeting: noticeMeetingOf(meeting, now()),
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

  return createAction(routes.meetings.sharedSend, {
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
  })
}

import { createAction } from 'remix/router'
import { redirect } from 'remix/response/redirect'

import type { DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type {
  Meeting,
  MeetingInvitee,
  MeetingStore,
  PendingEmail,
} from '../../data/meetings.server.ts'
import { cancelledDates } from '../../domain/cancellation.ts'
import { canCancel } from '../../domain/meeting-state.ts'
import { now, pragueInstant } from '../../domain/time.ts'
import { withoutVote } from '../../domain/votes.ts'
import type { Notice, NoticeMeeting } from '../../mail/send-notice.server.ts'
import type { signInRedirect } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.server.ts'

import type { CancelQuestion } from './cancel-dialog.tsx'
import { CANCEL_TEXT, cancellationsSentText, cancellingWaitsText } from './cancel-text.ts'
import type { PageContext } from './controller.tsx'
import type { Viewer } from './meeting-page.tsx'
import type { UnreachedAbout } from './unreached-text.ts'

/** A meeting as its organiser opened it. */
type FoundMeeting = {
  invitee: MeetingInvitee
  meeting: Meeting
  organiserName: string
  viewer: Viewer
}

type CancelDependencies = {
  confirmation: Pick<DateConfirmation, 'settle'>
  /** Sends e-mails one by one, records how the line answered each, and never throws. */
  deliver(
    key: string,
    name: string,
    emails: readonly PendingEmail[],
    noticeOf: (email: PendingEmail, link: string) => Notice,
  ): Promise<{ failed: number[]; sent: number }>
  /** Keeps who was not reached for the page the cancelling redirects to. */
  flashUnreached(
    context: PageContext,
    key: string,
    unreached: { about: UnreachedAbout; noticeIds: number[] },
  ): void
  meetings: Pick<MeetingStore, 'cancel' | 'find'>
  noticeMeetingOf(meeting: Meeting): NoticeMeeting
  /** The meeting for its organiser alone, or the answer anybody else gets. */
  organisedAt(
    context: PageContext & Parameters<typeof signInRedirect>[0],
    key: string,
  ): Promise<FoundMeeting | Response>
  /** The meeting's page with the dialog open over it. */
  renderQuestion(
    context: PageContext,
    found: FoundMeeting,
    question: CancelQuestion,
    init?: ResponseInit,
  ): Promise<Response>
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

/** _Zrušit schůzku_ before its date is confirmed: the dialog (`14q`) and what it sends. */
export function createCancelActions({
  confirmation,
  deliver,
  flashUnreached,
  meetings,
  noticeMeetingOf,
  organisedAt,
  renderQuestion,
}: CancelDependencies) {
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

  return {
    askCancel: createAction(routes.meetings.askCancel, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (!canCancel(meeting.state)) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderQuestion(context, found, cancelQuestion(meeting))
      },
    }),

    cancel: createAction(routes.meetings.cancel, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting, organiserName } = found
        let { key } = meeting
        let at = now()
        if (!canCancel(meeting.state)) return cancelRefused(context, meeting, at)

        /* Under 500, or the browser's runtime drops the page and its sentence with it. */
        let refuse = (isCalendarAnswering: boolean) =>
          renderQuestion(
            context,
            found,
            cancelQuestion(meeting, cancellingWaitsText(isCalendarAnswering)),
            { status: 409 },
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
    }),
  }
}

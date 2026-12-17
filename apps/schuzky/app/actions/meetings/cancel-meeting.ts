import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type {
  CancellationResult,
  MeetingCancellation,
} from '../../calendar/cancel-meeting.server.ts'
import type { Meeting, MeetingStore, PendingEmail } from '../../data/meetings.server.ts'
import { cancelledDates } from '../../domain/cancellation.ts'
import { canCancel } from '../../domain/meeting-state.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { now } from '../../domain/time.ts'
import { withoutVote } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { CancelQuestion } from './cancel-dialog.tsx'
import { CANCEL_TEXT, cancellingWaitsText, cancelUnknownText } from './cancel-text.ts'
import { flashCancelled } from './cancelled-toast.ts'
import { dateWindow } from './date-window.ts'
import type { EmailSending } from '../../mail/email-sending.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { noticeKey } from '../../mail/notice-key.ts'
import { noticeMeetingOf } from '../../mail/notice-meeting.ts'
import type { PageContext } from './page-context.ts'
import type { RenderMeeting } from './render-meeting.tsx'
import { flashUnreached } from './unreached.ts'

/** `14q`'s question: who tells people, whom, and whether an open link will show it. */
function cancelQuestion(meeting: Meeting, error?: string): CancelQuestion {
  let waiting = withoutVote(meeting)
  let event = meeting.state === 'confirmed' ? meeting.confirmedEvent : null
  return {
    error,
    event:
      event === null
        ? null
        : {
            calendarName: event.calendar.name,
            guests: meeting.invitees.filter((each) => each.kind === 'guest').length,
            invited: meeting.invitees.length,
            window: dateWindow(event.startsAt, event.endsAt),
          },
    hasOpenLink: meeting.state === 'voting' && meeting.openLink !== null,
    kind: 'cancel',
    recipients: meeting.invitees.filter((each) => each.email !== meeting.organiser).length,
    title: meeting.title,
    withoutVote: waiting.domain.length + waiting.guests.length,
  }
}

/** What `14r` says in the dialog after a cancellation that did not go through. */
function cancelError(
  result: Extract<CancellationResult, { status: 'confirming' | 'failed' | 'lost' }>,
): string {
  switch (result.status) {
    case 'confirming':
      return cancellingWaitsText(result.isCalendarAnswering)
    case 'failed':
      return CANCEL_TEXT[result.reason]
    case 'lost':
      return cancelUnknownText(true)
  }
}

/**
 * A cancellation of a meeting that can be cancelled no more: the page shows how it stands now,
 * and why (`14r`). Cancelled already is what the organiser wanted, so that toast is quiet.
 */
function cancelRefused(context: PageContext, meeting: Meeting): Response {
  let isCancelled = meeting.state === 'cancelled'
  flashToast(context, {
    message: isCancelled ? CANCEL_TEXT.already : CANCEL_TEXT.over,
    tone: isCancelled ? 'neutral' : 'error',
  })
  return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
}

/** _Zrušit schůzku_: the dialog (`14q`) and what it sends. */
export function createCancelActions({
  cancellation,
  deliver,
  meetings,
  organisedAt,
  renderMeeting,
}: {
  cancellation: MeetingCancellation
  deliver: EmailSending['deliver']
  meetings: Pick<MeetingStore, 'find'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  /** Tells everybody invited but the organiser that the meeting is cancelled (`14u`). */
  function sendCancellations(
    meeting: Meeting,
    organiser: { email: string; name: string },
    cancellations: readonly PendingEmail[],
    at: Temporal.Instant,
    startedAt: number | undefined,
  ): Promise<{ failed: number[]; sent: number }> {
    let carried = noticeMeetingOf(meeting, at)
    let dates = cancelledDates(meeting, at).map(({ endsAt, startsAt }) => ({
      end: endsAt.toString({ smallestUnit: 'minute' }),
      start: startsAt.toString({ smallestUnit: 'minute' }),
    }))
    return deliver(
      meeting.key,
      'Cancellation',
      cancellations,
      (cancellation, link) => ({
        dates,
        idempotencyKey: noticeKey(meeting.key, 'cancellation', cancellation.noticeId),
        isGuest: cancellation.isGuest,
        kind: 'cancellation',
        link,
        meeting: carried,
        organiser,
        to: cancellation.email,
      }),
      startedAt,
    )
  }

  return {
    askCancel: createAction(routes.meetings.askCancel, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        if (!canCancel(meeting, now())) {
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, cancelQuestion(meeting))
      },
    }),

    cancel: createAction(routes.meetings.cancel, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { key, organiser } = found.meeting
        let result = await cancellation.cancel(key)
        /* As the cancellation left it: the event may have moved since the dialog was drawn. */
        let at = now()
        let meeting = (await meetings.find(key, at)) ?? found.meeting
        if (result.status !== 'cancelled') {
          if (result.status === 'not-open' || !canCancel(meeting, at)) {
            return cancelRefused(context, meeting)
          }
          /* Under 500, or the browser's runtime drops the page and its sentence with it. */
          return renderMeeting(
            context,
            { ...found, meeting },
            undefined,
            { status: result.status === 'confirming' ? 409 : 400 },
            cancelQuestion(meeting, cancelError(result)),
          )
        }

        if (result.toldBy === 'calendar') {
          flashCancelled(context, meeting, { by: 'calendar' })
        } else {
          let { failed, sent } = await sendCancellations(
            meeting,
            { email: organiser, name: found.organiserName },
            result.cancellations,
            at,
            context.get(RequestStart),
          )
          flashUnreached(context, key, { about: 'cancellation', noticeIds: failed })
          flashCancelled(context, meeting, { by: 'app', sent })
        }
        return redirect(routes.meetings.show.href({ key }), 303)
      },
    }),
  }
}

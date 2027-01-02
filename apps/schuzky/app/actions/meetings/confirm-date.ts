import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type {
  ConfirmingCalendar,
  ConfirmResult,
  DateConfirmation,
} from '../../calendar/confirm-date.server.ts'
import type { CalendarEventStore } from '../../data/calendar-events.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { canConfirm } from '../../domain/meeting-state.ts'
import { now } from '../../domain/time.ts'
import type { GuestNews } from '../../mail/guest-news.server.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import { type ConfirmQuestion, MEET_FIELD, MEET_WANTED_FIELD } from './confirm-dialog.tsx'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { toldDetail } from './guest-news-text.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { NoCalendarQuestion } from './no-calendar-dialog.tsx'
import type { PageContext } from './page-context.ts'
import type { RenderMeeting } from './render-meeting.tsx'

/** `14c`'s question before the calendar is known. */
type AskedDate = Omit<ConfirmQuestion, 'calendar'>

/**
 * `14c`'s question for the date `slot` names, with the Meet box as the meeting asked for it;
 * `null` when the meeting does not propose it, when it neither votes nor waits for its date, or
 * when the date has begun (`14a`).
 */
function askedDate(meeting: Meeting, slot: string, at: Temporal.Instant): AskedDate | null {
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

const FAILURES = {
  'no-meet': CONFIRM_MESSAGES.noMeet,
  refused: CONFIRM_MESSAGES.refused,
  unavailable: CONFIRM_MESSAGES.unavailable,
} as const

/** What `14k` says in the dialog after a confirmation that did not go through. */
function confirmError(result: ConfirmResult): ConfirmQuestion['error'] | null {
  switch (result.status) {
    case 'failed':
      return { message: FAILURES[result.reason], tone: 'error' }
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

/** _Vybrat_ under a date (`14c`): the dialog and the confirmation it sends. */
export function createConfirmActions({
  associationCalendar,
  calendarEvents,
  confirmation,
  guestNews,
  meetings,
  organisedAt,
  renderMeeting,
}: {
  associationCalendar: Pick<ConfirmingCalendar, 'find'>
  calendarEvents: Pick<CalendarEventStore, 'pending'>
  confirmation: Pick<DateConfirmation, 'confirm'>
  guestNews: Pick<GuestNews, 'tell'>
  meetings: Pick<MeetingStore, 'find'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  /** `asked` with the calendar it goes into: an earlier attempt's, whose answer was lost, or the picked one. */
  async function questionOf(
    asked: AskedDate,
    key: string,
  ): Promise<ConfirmQuestion | NoCalendarQuestion> {
    let picked = await associationCalendar.find()
    if (picked === null) return { kind: 'no-calendar' }
    let attempt = await calendarEvents.pending(key)
    if (attempt !== null && attempt.calendar.id !== picked.id) {
      /* Whether that one has Meet is not known any more, so the box stays open. */
      return { ...asked, calendar: { hasMeet: true, name: attempt.calendar.name } }
    }
    return { ...asked, calendar: { hasMeet: picked.hasMeet, name: picked.name } }
  }

  return {
    askConfirm: createAction(routes.meetings.askConfirm, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let asked = askedDate(found.meeting, context.params.slot, now())
        if (asked === null) {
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
        let question = await questionOf(asked, found.meeting.key)
        return renderMeeting(context, found, undefined, undefined, question)
      },
    }),

    confirm: createAction(routes.meetings.confirm, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { meeting } = found
        let at = now()
        let asked = askedDate(meeting, context.params.slot, at)
        if (asked === null) return confirmRefused(context, meeting, context.params.slot)
        let form = context.get(FormData)
        let hasMeet = form.get(MEET_FIELD) === 'on'
        let isMeetWanted = hasMeet || form.get(MEET_WANTED_FIELD) === 'on'
        let result = await confirmation.confirm({
          at,
          hasMeet,
          key: meeting.key,
          slotId: asked.slotId,
        })
        if (result.status === 'confirmed') {
          /* An earlier attempt's event, found now, confirms the date that attempt asked for. */
          let isAsked = result.startsAt.equals(asked.startsAt)
          let sent = await guestNews.tell(meeting.key, context.get(RequestStart))
          flashToast(context, {
            detail: toldDetail(null, sent),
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
        /* Read after the attempt, which may have learnt that the calendar has no Meet. */
        let question = await questionOf({ ...asked, error, hasMeet: isMeetWanted }, meeting.key)
        return renderMeeting(
          context,
          found,
          undefined,
          { status: result.status === 'in-flight' ? 409 : 400 },
          question,
        )
      },
    }),
  }
}

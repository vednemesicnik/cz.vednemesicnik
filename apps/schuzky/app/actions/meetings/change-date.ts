import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type {
  DateChange,
  DateChangeResult,
  EventWindow,
} from '../../calendar/change-date.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { isCancellationPending } from '../../domain/cancellation.ts'
import { canChangeDate, datesToChangeTo } from '../../domain/date-change.ts'
import { now, pragueInstant } from '../../domain/time.ts'
import { leadingSlots, slotTotals } from '../../domain/votes.ts'
import type { GuestNews } from '../../mail/guest-news.server.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import { type ChangeDateQuestion, FROM_FIELD, SLOT_FIELD } from './change-date-dialog.tsx'
import { CHANGE_DATE_TEXT, changeUnknownText, changeWaitsText } from './change-date-text.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { toldDetail } from './guest-news-text.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { RenderMeeting } from './render-meeting.tsx'

/** A value of `SLOT_FIELD` names a date by its id; anything else chooses nothing. */
function chosenSlotId(value: FormDataEntryValue | null): string | null {
  return isRowId(value) ? value : null
}

/** The event's time as the dialog showed it; `null` when the form does not say it. */
function windowSeen(value: FormDataEntryValue | null): EventWindow | null {
  if (typeof value !== 'string') return null
  let [start, end] = value.split('/')
  if (start === undefined || end === undefined) return null
  try {
    return {
      endsAt: Temporal.PlainDateTime.from(end),
      startsAt: Temporal.PlainDateTime.from(start),
    }
  } catch {
    return null
  }
}

/** The dialog's question over `meeting` at `at`, or `null` when its date cannot be changed. */
function changeDateQuestion(
  meeting: Meeting,
  at: Temporal.Instant,
  answer: Pick<ChangeDateQuestion, 'chosen' | 'error' | 'isMissing'> = {
    chosen: null,
    error: null,
    isMissing: false,
  },
): ChangeDateQuestion | null {
  let { confirmedEvent: event, durationMinutes } = meeting
  if (event === null || !canChangeDate(meeting, at)) return null
  let slots = datesToChangeTo(meeting, at)
  let offered = new Set(slots.map((slot) => slot.id))
  let totals = slotTotals(meeting).filter(({ slotId }) => offered.has(slotId))
  let leading = leadingSlots(totals)
  return {
    ...answer,
    calendarName: event.calendar.name,
    current: { endsAt: event.endsAt, isMoved: event.isMoved, startsAt: event.startsAt },
    dates: slots.map((slot) => {
      let { maybe, no, yes } = totals.find(({ slotId }) => slotId === slot.id)!
      return {
        endsAt: slot.startsAt.add({ minutes: durationMinutes }),
        id: slot.id,
        isLeading: leading.has(slot.id),
        isWithoutVotes: maybe + no + yes === 0,
        startsAt: slot.startsAt,
        totals: { maybe, no, slotId: slot.id, yes },
      }
    }),
    guests: meeting.invitees.filter((each) => each.kind === 'guest').length,
    invited: meeting.invitees.length,
    /* The only date left comes with the form: there is nothing to choose. */
    isMissing: answer.isMissing && slots.length > 1,
    kind: 'change-date',
    title: meeting.title,
    voted: meeting.invitees.filter((each) => each.votedAt !== null).length,
  }
}

/** What the dialog says after a change that did not go through; `null` when it does not stay open. */
function changeError(result: DateChangeResult, meeting: Meeting, at: Temporal.Instant) {
  switch (result.status) {
    case 'failed':
      if (result.reason === 'unavailable') return CHANGE_DATE_TEXT.unavailable
      return result.isCalendarAnswering ? CHANGE_DATE_TEXT.refused : CHANGE_DATE_TEXT.silent
    case 'lost':
      return changeUnknownText(result.isCalendarAnswering, meeting.invitees.length > 1)
    case 'elsewhere':
      return datesToChangeTo(meeting, at).length === 1
        ? CHANGE_DATE_TEXT.elsewhereLastDate
        : CHANGE_DATE_TEXT.elsewhere
    default:
      return null
  }
}

/**
 * Why `meeting`, as it stands now, was not moved, for a change that leaves the dialog; `null` when
 * its event is gone, which the page itself says (`14b`).
 */
function refusal(meeting: Meeting, result: DateChangeResult, at: Temporal.Instant): string | null {
  let { confirmedEvent: event } = meeting
  if (meeting.state === 'cancelled') return CHANGE_DATE_TEXT.cancelled
  if (meeting.state === 'past') return CHANGE_DATE_TEXT.over
  if (meeting.state !== 'confirmed' || event === null) return null
  if (Temporal.Instant.compare(pragueInstant(event.endsAt), at) <= 0) return CHANGE_DATE_TEXT.over
  if (result.status === 'cancelling') return changeWaitsText(result.isCalendarAnswering)
  /* Nothing was asked of the calendar, for a form that came without a date. */
  if (isCancellationPending(meeting)) return changeWaitsText(true)
  return canChangeDate(meeting, at) ? CONFIRM_MESSAGES.begun : CHANGE_DATE_TEXT.noneLeft
}

/** _Změnit termín_ of a confirmed meeting: the dialog (`14w`) and the change it sends. */
export function createChangeDateActions({
  dateChange,
  guestNews,
  meetings,
  organisedAt,
  renderMeeting,
}: {
  dateChange: DateChange
  guestNews: Pick<GuestNews, 'tell'>
  meetings: Pick<MeetingStore, 'find'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askChangeDate: createAction(routes.meetings.askChangeDate, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let question = changeDateQuestion(found.meeting, now())
        if (question === null) {
          return redirect(routes.meetings.show.href({ key: found.meeting.key }), 303)
        }
        return renderMeeting(context, found, undefined, undefined, question)
      },
    }),

    changeDate: createAction(routes.meetings.changeDate, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { key } = found.meeting
        let show = routes.meetings.show.href({ key })
        let form = context.get(FormData)
        let chosen = chosenSlotId(form.get(SLOT_FIELD))
        let result: DateChangeResult =
          chosen === null
            ? { status: 'unknown-slot' }
            : await dateChange.change({
                from: windowSeen(form.get(FROM_FIELD)),
                key,
                slotId: chosen,
              })

        /* As the change left it: the event may have moved or gone since the dialog was drawn. */
        let at = now()
        let meeting = (await meetings.find(key, at)) ?? found.meeting
        if (result.status === 'changed') {
          let isToldByCalendar = result.isSent && meeting.invitees.length > 1
          let sent = await guestNews.tell(key, context.get(RequestStart))
          flashToast(context, {
            detail: toldDetail(isToldByCalendar ? CHANGE_DATE_TEXT.byCalendar : null, sent),
            message: CHANGE_DATE_TEXT.done,
            tone: 'neutral',
          })
          return redirect(show, 303)
        }

        let error = changeError(result, meeting, at)
        let isMissing = result.status === 'unknown-slot'
        if (error !== null || isMissing) {
          let isElsewhere = result.status === 'elsewhere'
          let question = changeDateQuestion(meeting, at, {
            /* Chosen against another date than the one that holds now, so asked again. */
            chosen: isElsewhere ? null : chosen,
            error,
            isMissing,
          })
          if (question !== null) {
            /* Under 500, or the browser's runtime drops the page and its sentence with it. */
            return renderMeeting(
              context,
              { ...found, meeting },
              undefined,
              { status: isElsewhere ? 409 : 400 },
              question,
            )
          }
        }
        let message = refusal(meeting, result, at)
        if (message !== null) flashToast(context, { message, tone: 'error' })
        return redirect(show, 303)
      },
    }),
  }
}

import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { ConfirmResult, DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { canConfirm } from '../../domain/meeting-state.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.server.ts'
import { type ConfirmQuestion, MEET_FIELD } from './confirm-dialog.tsx'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { PageContext } from './page-context.ts'
import type { RenderMeeting } from './render-meeting.tsx'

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
          result.reason === 'unavailable' ? CONFIRM_MESSAGES.unavailable : CONFIRM_MESSAGES.refused,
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

/** _Vybrat_ under a date (`14c`): the dialog and the confirmation it sends. */
export function createConfirmActions({
  confirmation,
  meetings,
  organisedAt,
  renderMeeting,
}: {
  confirmation: Pick<DateConfirmation, 'confirm'>
  meetings: Pick<MeetingStore, 'find'>
  organisedAt: MeetingAccess['organisedAt']
  renderMeeting: RenderMeeting
}) {
  return {
    askConfirm: createAction(routes.meetings.askConfirm, {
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
    }),

    confirm: createAction(routes.meetings.confirm, {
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
    }),
  }
}

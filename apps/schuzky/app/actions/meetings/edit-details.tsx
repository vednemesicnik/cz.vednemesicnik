import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { DetailsChange, DetailsChangeResult } from '../../calendar/change-details.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import { textsNotIn } from '../../domain/detail-texts.ts'
import {
  changedDetails,
  type DetailsForm,
  readDetailsForm,
  redrawnDetails,
  storedDetails,
} from '../../domain/details-change.ts'
import { canChangeDate, datesToChangeTo } from '../../domain/date-change.ts'
import { canChangeEvent, hasEventToCome } from '../../domain/event-change.ts'
import { checkTexts } from '../../domain/meeting-form.ts'
import { canConfirm } from '../../domain/meeting-state.ts'
import { now } from '../../domain/time.ts'
import type { GuestNews } from '../../mail/guest-news.server.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import { flashFinished, type ReadCalendar } from './calendar-reading.ts'
import { EditDetailsPage, type SaveCallout, type TextErrors } from './edit-details-page.tsx'
import { deletedText, DETAILS_TEXT, saveUnknownText, saveWaitsText } from './edit-details-text.ts'
import { EDIT_TEXT } from './edit-text.ts'
import { toldDetail } from './guest-news-text.ts'
import { labelledTexts } from './labelled-texts.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { PageContext } from './page-context.ts'
import { UnsavedEditPage } from './unsaved-edit-page.tsx'

/** Over the form after a save that did not go through. */
function saveCallout(
  result: Exclude<DetailsChangeResult, { status: 'not-open' | 'saved' }>,
  meeting: Meeting,
  form: DetailsForm,
): SaveCallout {
  switch (result.status) {
    case 'failed':
      if (result.reason === 'unavailable') {
        return { message: DETAILS_TEXT.unavailable, note: DETAILS_TEXT.copyNow }
      }
      return { message: result.isCalendarAnswering ? DETAILS_TEXT.refused : DETAILS_TEXT.silent }
    case 'lost':
      return {
        message: saveUnknownText(result.isCalendarAnswering, meeting.invitees.length > 1),
      }
    case 'cancelling': {
      let hasChange = Object.keys(changedDetails(meeting, form)).length > 0
      return { message: saveWaitsText(result.isCalendarAnswering, hasChange) }
    }
  }
}

/** _Upravit schůzku_ once its date is confirmed: the form of its texts and its save. */
export function createEditDetailsActions({
  detailsChange,
  guestNews,
  meetings,
  organisedAt,
  readCalendar,
}: {
  detailsChange: DetailsChange
  guestNews: Pick<GuestNews, 'tell'>
  meetings: Pick<MeetingStore, 'find'>
  organisedAt: MeetingAccess['organisedAt']
  readCalendar: ReadCalendar
}) {
  /** The form over the meeting as it is now, with what was typed where it was not saved. */
  function renderForm(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    refused?: { callout?: SaveCallout; errors?: TextErrors; form: DetailsForm; status: number },
  ): Promise<Response> | Response {
    let at = now()
    return context.render(
      <EditDetailsPage
        callout={refused?.callout}
        canChangeDate={canChangeDate(meeting, at)}
        errors={refused?.errors ?? {}}
        form={
          refused === undefined ? storedDetails(meeting) : redrawnDetails(meeting, refused.form)
        }
        hasDateLeft={datesToChangeTo(meeting, at).length > 0}
        meeting={meeting}
        toast={takeToast(context)}
        user={user}
      />,
      { status: refused?.status ?? 200 },
    )
  }

  /**
   * A save sent for a meeting that can be changed no more: what was typed as text (`14n`), or only
   * a toast when nothing typed is left to show. Where nothing was changed, nothing is called
   * unsaved, and of a deleted event the meeting's page says all there is.
   */
  function saveTooLate(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    form: DetailsForm,
  ): Promise<Response> | Response {
    let changed = changedDetails(meeting, form)
    let unsaved = labelledTexts(textsNotIn(meeting, changed))
    /* Voting again: the organiser extended it once the event was gone. */
    let isDeleted = meeting.state === 'pick' || meeting.state === 'voting'
    let end = meeting.state === 'cancelled' ? DETAILS_TEXT.alreadyCancelled : DETAILS_TEXT.over
    if (unsaved.length === 0) {
      let sentences = [
        ...(isDeleted ? [] : [end]),
        /* A text that was emptied: a change, though there is nothing of it to show. */
        ...(Object.keys(changed).length === 0 ? [] : [DETAILS_TEXT.notSaved]),
      ]
      if (sentences.length > 0) {
        flashToast(context, { message: sentences.join(' '), tone: 'error' })
      }
      return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
    }
    let at = now()
    let message = isDeleted
      ? deletedText(meeting.slots.some((slot) => canConfirm(meeting.state, slot.startsAt, at)))
      : `${end} ${DETAILS_TEXT.notSaved}`
    return context.render(
      <UnsavedEditPage meeting={meeting} message={message} unsaved={unsaved} user={user} />,
      { status: 409 },
    )
  }

  return {
    editDetails: createAction(routes.meetings.editDetails, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        let { key } = found.meeting
        let read = await readCalendar(key)
        let meeting = read.isChanged ? await meetings.find(key, now()) : found.meeting
        if (found.viewer.kind !== 'domain' || meeting === null || !canChangeEvent(meeting, now())) {
          flashFinished(context, found.meeting, read)
          return redirect(routes.meetings.show.href({ key }), 303)
        }
        return renderForm(context, found.viewer.user, meeting)
      },
    }),

    saveDetails: createAction(routes.meetings.saveDetails, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        if (found.viewer.kind !== 'domain') return new Response('Forbidden', { status: 403 })
        let { user } = found.viewer
        let { key } = found.meeting
        let form = readDetailsForm(context.get(FormData))
        let { errors } = checkTexts(form)
        if (Object.keys(errors).length > 0) {
          return hasEventToCome(found.meeting, now())
            ? renderForm(context, user, found.meeting, { errors, form, status: 400 })
            : saveTooLate(context, user, found.meeting, form)
        }

        let result = await detailsChange.change({ form, key })
        /* As the change left it: the event may have moved, changed or gone meanwhile. */
        let meeting = (await meetings.find(key, now())) ?? found.meeting
        if (result.status === 'saved') {
          let isToldByCalendar = result.isSent && meeting.invitees.length > 1
          let sent = await guestNews.tell(key, context.get(RequestStart))
          flashToast(context, {
            detail: toldDetail(isToldByCalendar ? DETAILS_TEXT.byCalendar : null, sent),
            message: EDIT_TEXT.saved,
            tone: 'neutral',
          })
          return redirect(routes.meetings.show.href({ key }), 303)
        }
        if (result.status === 'not-open' || meeting.state !== 'confirmed') {
          return saveTooLate(context, user, meeting, form)
        }
        return renderForm(context, user, meeting, {
          callout: saveCallout(result, meeting, form),
          form,
          status: result.status === 'cancelling' ? 409 : 400,
        })
      },
    }),
  }
}

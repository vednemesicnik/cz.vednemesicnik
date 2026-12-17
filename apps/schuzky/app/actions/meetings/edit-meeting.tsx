import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { EditResult, Meeting, MeetingStore } from '../../data/meetings.server.ts'
import {
  editableOf,
  type EditFormErrors,
  type EditFormValues,
  hasRewrittenDate,
  readEditForm,
  redrawnForm,
  storedForm,
} from '../../domain/meeting-edit.ts'
import { canChangeEvent } from '../../domain/event-change.ts'
import { canConfirm } from '../../domain/meeting-state.ts'
import { hasUnsavedChange, unsavedTexts } from '../../domain/unsaved-edit.ts'
import { now, pragueDate, shortDay, wallTime } from '../../domain/time.ts'
import { votingTomorrow } from '../../domain/voting-extension.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import { type EditCallout, EditMeetingPage } from './edit-meeting-page.tsx'
import {
  ALREADY_CANCELLED_MESSAGE,
  ALREADY_CONFIRMED_MESSAGE,
  changesCapText,
  changesSentText,
  confirmedMeanwhileText,
  confirmingText,
  EDIT_TEXT,
  locksChangedText,
  notSavedText,
  VOTING_ENDED_MESSAGE,
  VOTING_ENDED_REASON,
  VOTING_OVER_MESSAGE,
  votingOverText,
} from './edit-text.ts'
import type { EmailSending } from '../../mail/email-sending.ts'
import { labelledTexts } from './labelled-texts.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import { noticeKey } from '../../mail/notice-key.ts'
import { noticeMeetingOf } from '../../mail/notice-meeting.ts'
import type { PageContext } from './page-context.ts'
import { flashUnreached } from './unreached.ts'
import { UnsavedEditPage } from './unsaved-edit-page.tsx'
import { canExtend, type WhileVoting } from './while-voting.ts'

/** _Upravit schůzku_ while it votes (`14f`): the form and its save. */
export function createEditActions({
  confirmation,
  deliver,
  meetings,
  organisedAt,
  pastVoting,
  votingOrganisedAt,
}: {
  confirmation: Pick<DateConfirmation, 'settle'>
  deliver: EmailSending['deliver']
  meetings: Pick<MeetingStore, 'edit' | 'find' | 'reminderState'>
  organisedAt: MeetingAccess['organisedAt']
  pastVoting: WhileVoting['pastVoting']
  votingOrganisedAt: WhileVoting['votingOrganisedAt']
}) {
  /** `14f`'s form over the meeting as it is now, as it was sent where it was refused. */
  async function renderEdit(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    refused?: {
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
        : redrawnForm(current, refused.form, refused.errors ?? {})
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
   * An edit sent for a meeting that no longer votes: a changed form again while voting can be
   * extended (`14g`), else what was typed as text, or only a toast when nothing typed is worth
   * keeping (`14n`).
   */
  function editTooLate(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    form: EditFormValues,
  ): Promise<Response> | Response {
    let current = editableOf(meeting)
    let hasChange = hasUnsavedChange(current, form)
    let isExtendable = canExtend(meeting)
    if (isExtendable && hasChange) {
      let formCallout: EditCallout = { message: VOTING_ENDED_MESSAGE, tone: 'error' }
      return renderEdit(context, user, meeting, { form, formCallout, status: 409 })
    }
    let isConfirmed = meeting.state === 'confirmed'
    let isCancelled = meeting.state === 'cancelled'
    let { starts, ...texts } = unsavedTexts(current, form)
    let dates = isConfirmed
      ? undefined
      : starts.map((start) => `${shortDay(start.toPlainDate())}, ${wallTime(start)}`).join('\n')
    let unsaved = [
      ...labelledTexts(texts),
      ...(dates === undefined || dates === '' ? [] : [{ label: 'Nové termíny', text: dates }]),
    ]
    if (unsaved.length === 0) {
      let reason = isExtendable ? VOTING_ENDED_REASON : VOTING_OVER_MESSAGE
      if (isConfirmed) reason = ALREADY_CONFIRMED_MESSAGE
      if (isCancelled) reason = ALREADY_CANCELLED_MESSAGE
      flashToast(context, { message: hasChange ? notSavedText(reason) : reason, tone: 'error' })
      return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
    }
    let at = now()
    let hasDateAhead = meeting.slots.some((slot) => canConfirm(meeting.state, slot.startsAt, at))
    let message = votingOverText(hasDateAhead)
    if (isConfirmed) message = confirmedMeanwhileText(canChangeEvent(meeting, at))
    if (isCancelled) message = notSavedText(ALREADY_CANCELLED_MESSAGE)
    return context.render(
      <UnsavedEditPage meeting={meeting} message={message} unsaved={unsaved} user={user} />,
      { status: 409 },
    )
  }

  /** Tells everybody who had voted how the dates changed (`14h`), and how many it reached. */
  function sendChanges(
    meeting: Meeting,
    organiser: { email: string; name: string },
    saved: Extract<EditResult, { status: 'saved' }>,
    at: Temporal.Instant,
    startedAt: number | undefined,
  ): Promise<{ failed: number[]; sent: number }> {
    let carried = noticeMeetingOf(meeting, at)
    let added = saved.added.map((start) => start.toString({ smallestUnit: 'minute' }))
    return deliver(
      meeting.key,
      'Changed dates',
      saved.changes,
      (change, link) => ({
        added,
        idempotencyKey: noticeKey(meeting.key, 'dates-changed', change.noticeId),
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
      }),
      startedAt,
    )
  }

  return {
    edit: createAction(routes.meetings.edit, {
      async handler(context) {
        let found = await votingOrganisedAt(context, context.params.key)
        if (found instanceof Response) return found
        return renderEdit(context, found.user, found.meeting)
      },
    }),

    saveEdit: createAction(routes.meetings.saveEdit, {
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
          let meeting = await current()
          let hasChange = hasUnsavedChange(editableOf(meeting), form)
          let formCallout: EditCallout = {
            message: confirmingText(settlement.isCalendarAnswering, hasChange),
            tone: 'error',
          }
          return renderEdit(context, user, meeting, { form, formCallout, status: 409 })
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
              formCallout: {
                message: confirmingText(true, hasUnsavedChange(editableOf(meeting), form)),
                tone: 'error',
              },
              status: 409,
            })
          case 'locks-changed':
            return renderEdit(context, user, meeting, {
              errors: result.errors,
              form,
              formCallout: {
                message: locksChangedText(result.change, {
                  hasRemoved: form.removedStarts.length > 0,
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
                  hasRemoved: form.removedStarts.length > 0,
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
        let { failed, sent } = await sendChanges(
          meeting,
          organiser,
          result,
          at,
          context.get(RequestStart),
        )
        flashUnreached(context, key, { about: 'dates-changed', noticeIds: failed })
        flashToast(context, {
          detail: sent > 0 ? changesSentText(sent) : undefined,
          message: EDIT_TEXT.saved,
          tone: 'neutral',
        })
        return redirect(routes.meetings.show.href({ key }), 303)
      },
    }),
  }
}

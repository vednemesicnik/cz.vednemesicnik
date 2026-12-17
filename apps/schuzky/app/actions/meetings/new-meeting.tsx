import { randomBytes } from 'node:crypto'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { MeetingStore, NewInvitee } from '../../data/meetings.server.ts'
import {
  checkMeetingForm,
  type MeetingFormErrors,
  type MeetingFormValues,
  MESSAGES,
  withTypedAsChips,
} from '../../domain/meeting-form.ts'
import { type InvitedPerson, MAX_INVITEES } from '../../domain/public/invitees.ts'
import { now, pragueDate } from '../../domain/time.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import type { EmailSending } from '../../mail/email-sending.ts'
import {
  groupRefusedMessage,
  partlySentMessage,
  REMIND_UNREACHED,
  sentMessage,
  unknownAddressMessage,
} from './invitation-text.ts'
import { emptyMeetingForm, type FormCallout, NewMeetingPage } from './new-meeting-page.tsx'
import {
  CREATED_MESSAGE,
  GROUPS_UNAVAILABLE_MESSAGE,
  MEETING_CAP_MESSAGE,
  noticeCapMessage,
} from './new-meeting-text.ts'
import { flashOpenLinkFresh } from './open-link-fresh.ts'
import type { PageContext } from './page-context.ts'
import { requireOrganiser } from './require-organiser.ts'
import type { InviteeResolver, ListedGroups } from './resolve-invitees.server.ts'

/** The form's own key, which a second send of the same form is told by. */
function newSubmissionKey(): string {
  return randomBytes(16).toString('base64url')
}

function isSubmissionKey(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(value)
}

function organiserOf(user: SignedInUser): InvitedPerson {
  return { email: user.email, name: user.displayName }
}

/** _Nová schůzka_ (`12a`): the form and its save. */
export function createNewMeetingActions({
  domain,
  inviteeResolver,
  meetings,
  sendInvitations,
}: {
  /** Without the `@`. */
  domain: string
  inviteeResolver: InviteeResolver
  meetings: Pick<MeetingStore, 'create'>
  sendInvitations: EmailSending['sendInvitations']
}) {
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
    let at = now()
    /* What was typed and not yet a chip stays typed, the addresses the form read included. */
    return context.render(
      <NewMeetingPage
        at={at}
        choices={await inviteeResolver.choicesOf(values, state.listed ?? new Map())}
        domain={domain}
        errors={state.errors ?? {}}
        formCallout={state.formCallout}
        minDay={pragueDate(at).toString()}
        organiser={organiserOf(user)}
        toast={takeToast(context)}
        user={user}
        values={values}
      />,
      init,
    )
  }

  return {
    new: createAction(routes.meetings.new, {
      middleware: [requireOrganiser()],
      async handler(context) {
        let user = context.auth.identity
        return renderForm(context, user, { values: emptyMeetingForm(newSubmissionKey()) })
      },
    }),

    create: createAction(routes.meetings.create, {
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
        if (outcome.status === 'unknown-address') {
          return refuse({ errors: { invitees: unknownAddressMessage(outcome.email) }, listed })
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
            durationMinutes: draft.durationMinutes,
            key: result.key,
            slots: draft.slots.map((start) => start.toString({ smallestUnit: 'minute' })),
            title: draft.title,
          },
          result.invitations,
          context.get(RequestStart),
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
    }),
  }
}

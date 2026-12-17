import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { canOrganise } from '../../auth/organiser.server.ts'
import type { DateConfirmation } from '../../calendar/confirm-date.server.ts'
import type { Meeting, MeetingStore } from '../../data/meetings.server.ts'
import {
  checkAsked,
  type InviteeValues,
  readInvitees,
  withTypedAsChips,
} from '../../domain/meeting-form.ts'
import { MAX_INVITEES, tooManyText } from '../../domain/public/invitees.ts'
import { now, pragueDate } from '../../domain/time.ts'
import { votingTomorrow } from '../../domain/voting-extension.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { RequestStart } from '../../middleware/request-start.server.ts'
import { routes } from '../../routes.ts'
import {
  flashToast,
  type PageToast,
  takeToast,
} from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { EmailSending } from '../../mail/email-sending.ts'
import {
  groupRefusedMessage,
  INVITE_TEXT,
  inviteCapText,
  inviteSpentText,
  invitingWaitsText,
  onlyEmptyGroupsText,
  partlyInvitedMessage,
  REMIND_UNREACHED,
  sentMessage,
  skippedText,
  unknownAddressMessage,
} from './invitation-text.ts'
import { type InviteCallout, InvitePage } from './invite-page.tsx'
import type { MeetingAccess } from './meeting-access.tsx'
import { noticeMeetingOf } from '../../mail/notice-meeting.ts'
import type { PageContext } from './page-context.ts'
import type { InviteeResolver, ListedGroups } from './resolve-invitees.server.ts'
import { canExtend, type WhileVoting } from './while-voting.ts'

/** What the toast says after _Pozvat_ (`14m`). */
function invitedToast(sent: number, failed: number, skipped: number): PageToast {
  if (sent + failed === 0) return { message: INVITE_TEXT.everybodyInvited, tone: 'neutral' }
  if (failed > 0) {
    return {
      detail: REMIND_UNREACHED,
      message: partlyInvitedMessage(sent, failed),
      tone: 'error',
    }
  }
  return {
    detail: skipped === 0 ? undefined : skippedText(skipped),
    message: sentMessage(sent),
    tone: 'neutral',
  }
}

/** _Pozvat další_ while it votes (`14l`): the form and its send. */
export function createInviteActions({
  confirmation,
  domain,
  inviteeResolver,
  meetings,
  organisedAt,
  pastVoting,
  sendInvitations,
  votingOrganisedAt,
}: {
  confirmation: Pick<DateConfirmation, 'settle'>
  /** Without the `@`. */
  domain: string
  inviteeResolver: InviteeResolver
  meetings: Pick<MeetingStore, 'find' | 'invite' | 'reminderState'>
  organisedAt: MeetingAccess['organisedAt']
  pastVoting: WhileVoting['pastVoting']
  sendInvitations: EmailSending['sendInvitations']
  votingOrganisedAt: WhileVoting['votingOrganisedAt']
}) {
  /** `14l`'s page over the meeting as it is now, with the selection a refused send brought back. */
  async function renderInvite(
    context: PageContext,
    user: SignedInUser,
    meeting: Meeting,
    refused?: {
      error?: string
      formCallout?: InviteCallout
      listed?: ListedGroups
      status: number
      values: InviteeValues
    },
  ): Promise<Response> {
    let at = now()
    let { remaining } = await meetings.reminderState({ at, key: meeting.key })
    let values = refused?.values
    return context.render(
      <InvitePage
        choices={
          values === undefined
            ? []
            : await inviteeResolver.choicesOf(values, refused?.listed ?? new Map())
        }
        domain={domain}
        error={refused?.error}
        formCallout={refused?.formCallout}
        isAfterSend={refused !== undefined}
        meeting={meeting}
        remainingEmails={remaining}
        spent={
          /* A refusal about the voting itself goes first: the selection stays with it. */
          remaining === 0 && meeting.state === 'voting'
            ? inviteSpentText(votingTomorrow(meeting, pragueDate(at)), refused !== undefined)
            : undefined
        }
        toast={takeToast(context)}
        typed={values?.invitedTyped ?? ''}
        user={user}
      />,
      { status: refused?.status ?? 200 },
    )
  }

  return {
    invite: createAction(routes.meetings.invite, {
      async handler(context) {
        let found = await votingOrganisedAt(context, context.params.key)
        if (found instanceof Response) return found
        /* New addresses get what the meeting says, so it takes the right to create one. */
        if (!(await canOrganise(context))) return new Response('Forbidden', { status: 403 })
        return renderInvite(context, found.user, found.meeting)
      },
    }),

    sendInvite: createAction(routes.meetings.sendInvite, {
      async handler(context) {
        let found = await organisedAt(context, context.params.key)
        if (found instanceof Response) return found
        if (found.viewer.kind !== 'domain' || !(await canOrganise(context))) {
          return new Response('Forbidden', { status: 403 })
        }
        let { user } = found.viewer
        let { key } = found.meeting
        let at = now()
        let current = async () => (await meetings.find(key, at)) ?? found.meeting
        let values = withTypedAsChips(readInvitees(context.get(FormData)))
        let listed: ListedGroups = new Map()
        let refuse = async (
          state: { error?: string; formCallout?: InviteCallout },
          status = 400,
        ): Promise<Response> =>
          renderInvite(context, user, await current(), { ...state, listed, status, values })
        /* Voting is over: the selection waits only while voting can be extended (`14m`). */
        let tooLate = (meeting: Meeting): Promise<Response> | Response => {
          if (canExtend(meeting)) {
            return refuse({ formCallout: { message: INVITE_TEXT.votingEnded, tone: 'error' } }, 409)
          }
          let message = INVITE_TEXT.votingOver
          if (meeting.state === 'confirmed') message = INVITE_TEXT.alreadyConfirmed
          if (meeting.state === 'cancelled') message = INVITE_TEXT.alreadyCancelled
          flashToast(context, { message, tone: 'error' })
          return redirect(routes.meetings.show.href({ key }), 303)
        }

        if (found.meeting.state !== 'voting') {
          return tooLate(await pastVoting(found.meeting, at))
        }
        let { error, groups, people } = checkAsked(values)
        if (error !== undefined) return refuse({ error })
        if (people.length === 0 && groups.length === 0) {
          return refuse({ error: INVITE_TEXT.nobodyChosen })
        }
        /* Checked before the directory is asked for names, the groups' members once they are
           listed too, so a form cannot make it look up more people than a meeting holds. */
        let invited = new Set(found.meeting.invitees.map((invitee) => invitee.email))
        let isTooMany = (emails: readonly string[]) =>
          invited.size + emails.filter((email) => !invited.has(email)).length > MAX_INVITEES
        let refuseTooMany = () =>
          refuse({ error: tied`${tooManyText(invited.size, values.groups.length > 0)}` })
        if (isTooMany(people)) return refuseTooMany()

        let resolved = await inviteeResolver.resolve(people, groups, values, invited)
        /* A group typed as a person is drawn back as the group it is, counted. */
        values = { ...values, ...resolved.asked }
        listed = resolved.listed
        if (resolved.outcome.status === 'refused') {
          return refuse({ error: groupRefusedMessage(resolved.outcome.group) })
        }
        if (resolved.outcome.status === 'unknown-address') {
          return refuse({ error: unknownAddressMessage(resolved.outcome.email) })
        }
        if (resolved.outcome.status === 'unavailable') {
          return refuse({
            formCallout: { message: INVITE_TEXT.groupUnavailable, tone: 'warning' },
          })
        }
        /* Not the toast of a selection invited already: here somebody is still to be chosen. */
        if (resolved.outcome.people.length === 0) {
          return refuse({ error: onlyEmptyGroupsText(listed.size) })
        }
        if (isTooMany(resolved.outcome.people.map((person) => person.email))) {
          return refuseTooMany()
        }

        let settlement = await confirmation.settle(key, at)
        if (settlement.status === 'waiting') {
          let message = invitingWaitsText(settlement.isCalendarAnswering)
          return refuse({ formCallout: { message, tone: 'error' } }, 409)
        }
        let result = await meetings.invite({
          at,
          dropping: settlement.status === 'clear' ? settlement.dropping : null,
          invitees: await inviteeResolver.named(resolved.outcome.people),
          key,
        })
        switch (result.status) {
          case 'not-voting':
            return tooLate(await current())
          case 'confirming':
            return refuse({ formCallout: { message: invitingWaitsText(true), tone: 'error' } }, 409)
          case 'too-many':
            return refuse({
              error: tied`${tooManyText(MAX_INVITEES - result.room, values.groups.length > 0)}`,
            })
          case 'notice-cap': {
            let tomorrow = votingTomorrow(await current(), pragueDate(at))
            let message = inviteCapText(result.recipients, result.remaining, tomorrow)
            return refuse({ formCallout: { message, tone: 'warning' } }, 429)
          }
          case 'invited':
            break
        }

        let { failed, sent } = await sendInvitations(
          { email: user.email, name: user.displayName },
          noticeMeetingOf(await current(), at),
          result.invitations,
          context.get(RequestStart),
        )
        flashToast(context, invitedToast(sent, failed.length, result.skipped))
        return redirect(routes.meetings.show.href({ key }), 303)
      },
    }),
  }
}

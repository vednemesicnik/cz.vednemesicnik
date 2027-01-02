import { Auth } from 'remix/middleware/auth'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { AskRequestStatus } from '../../accounts/request-status.server.ts'
import { canOrganise } from '../../auth/organiser.server.ts'
import type { MeetingStore, VoteValue } from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { UnreachedStore } from '../../data/unreached-guests.server.ts'
import { hasAccountPrompt } from '../../domain/account-prompt.ts'
import { canChangeDate } from '../../domain/date-change.ts'
import { canChangeEvent } from '../../domain/event-change.ts'
import { canCancel } from '../../domain/meeting-state.ts'
import { now } from '../../domain/time.ts'
import { meetingStatusFor, overviewFor, slotsWithoutVote, withoutVote } from '../../domain/votes.ts'
import { sharedLink } from '../../meetings/links.ts'
import type { EstimatesFor } from './calendar-estimates.ts'
import type { FoundMeeting } from './meeting-access.tsx'
import {
  MeetingPage,
  type MeetingQuestion,
  type OrganiserParts,
  type OwnBallot,
} from './meeting-page.tsx'
import { isVoteFormShown } from './vote-form-shown.ts'
import { takeOpenLinkFresh } from './open-link-fresh.ts'
import type { PageContext } from './page-context.ts'
import { reminderBlock } from './reminder-text.ts'
import { takeUnreached } from './unreached.ts'
import type { UnreachedPeople } from './unreached-callout.tsx'
import { takeVoteConfirmed } from './vote-arrival.ts'
import { canExtend } from './while-voting.ts'

export type RenderMeeting = ReturnType<typeof createRenderMeeting>

/** The drawing of a meeting's page for whoever the meeting lets in. */
export function createRenderMeeting({
  askRequestStatus,
  estimatesFor,
  meetings,
  notices,
  origin,
  unreachedGuests,
  zadostiOrigin,
}: {
  /** Whether a guest's request for an account waits in Žádosti (`13d`). */
  askRequestStatus: AskRequestStatus
  /** What the calendars say of who has not voted, as far as the viewer may see it. */
  estimatesFor: EstimatesFor
  meetings: Pick<MeetingStore, 'reminderState'>
  notices: Pick<NoticeStore, 'failedAddresses'>
  /** Where the app is reached, which the open link starts with. */
  origin: string
  unreachedGuests: UnreachedStore
  /** Where Žádosti is reached, for the link to ask for an account (`13b`). */
  zadostiOrigin: string
}) {
  /**
   * Whom an e-mail did not reach. Those of changed dates come first, since they are told only now.
   */
  async function unreachedPeople(
    context: PageContext,
    key: string,
    at: Temporal.Instant,
  ): Promise<UnreachedPeople | null> {
    let noticeIds = takeUnreached(context, key)
    let addresses = noticeIds === null ? [] : await notices.failedAddresses(key, noticeIds)
    return addresses.length > 0
      ? { about: 'dates-changed', addresses }
      : unreachedGuests.unreached(key, at)
  }

  /** What the organiser alone gets on the meeting's page (`14a`, `14b`, `14j`, `14s`, `17b`). */
  async function organiserPartsOf(
    context: PageContext,
    found: FoundMeeting,
    question?: MeetingQuestion,
    isVoteFormOpen = false,
  ): Promise<OrganiserParts | undefined> {
    let { meeting, viewer } = found
    if (viewer.kind !== 'domain' || viewer.user.email !== meeting.organiser) return undefined
    let at = now()
    let isVoting = meeting.state === 'voting'
    let link = isVoting ? meeting.openLink : null
    let isFresh = takeOpenLinkFresh(context, meeting.key)
    let waiting = withoutVote(meeting)
    let recipients = waiting.domain.length + waiting.guests.length
    let reminder =
      isVoting && recipients > 0
        ? reminderBlock(
            await meetings.reminderState({ at, key: meeting.key }),
            recipients,
            meeting.deadline,
            at,
          )
        : null
    let isCancellable = canCancel(meeting, at)
    let attempt = isCancellable ? (meeting.confirmedEvent?.cancelAttempt ?? null) : null
    return {
      canCancel: isCancellable,
      cancelAttempt:
        attempt === null
          ? null
          : { ...attempt, isCalendarAnswering: found.isCalendarSilent !== true },
      canChangeDate: canChangeDate(meeting, at),
      canEdit: isVoting,
      canEditDetails: canChangeEvent(meeting, at),
      canExtend: canExtend(meeting),
      canInvite: isVoting && (await canOrganise(context as Parameters<typeof canOrganise>[0])),
      canTurnOnLink: isVoting && meeting.openLink === null,
      isVoteFormOpen: isVoting && isVoteFormOpen,
      reminderRefusal: reminder,
      openLink:
        link === null
          ? null
          : {
              createdAt: link.createdAt,
              isFresh,
              joined: meeting.invitees.filter((each) => each.arrivedVia === 'open-link').length,
              url: sharedLink(origin, meeting.key, link.key),
            },
      question,
      unreached: await unreachedPeople(context, meeting.key, at),
    }
  }

  /**
   * The meeting's page, with the viewer's vote as sent or as a refused form brought it back; the
   * organiser's form open only at its own address or after a refused send (`14a`).
   */
  async function renderMeeting(
    context: PageContext,
    found: FoundMeeting,
    refused?: { choices: Map<string, VoteValue>; missing: Set<string> },
    init?: ResponseInit,
    question?: MeetingQuestion,
    isVoteFormOpen = false,
  ): Promise<Response> {
    let { invitee, meeting, organiserName, viewer } = found
    let sent = new Map(
      meeting.votes
        .filter((vote) => vote.inviteeId === invitee.id)
        .map((vote) => [vote.slotId, vote.value]),
    )
    /* One clock read, so the overview's begun dates and the page's sentences agree. */
    let at = now()
    let organiserParts = await organiserPartsOf(context, found, question, isVoteFormOpen)
    let auth = context.get(Auth) as { ok: boolean } | undefined
    let hasPrompt = hasAccountPrompt({
      invitee,
      isSignedIn: auth?.ok === true,
      state: meeting.state,
      viewer: viewer.kind,
    })
    let [{ estimates, own }, request] = await Promise.all([
      estimatesFor({
        at,
        invitee,
        isFormShown: isVoteFormShown(meeting, organiserParts),
        meeting,
        viewer,
      }),
      hasPrompt ? askRequestStatus(invitee.email) : null,
    ])
    let ballot: OwnBallot = {
      calendar: own,
      choices: refused?.choices ?? sent,
      inviteeId: invitee.id,
      missing: refused?.missing ?? new Set(),
      votedAt: invitee.votedAt,
      withoutVote: new Set(slotsWithoutVote(meeting, invitee)),
    }
    return context.render(
      <MeetingPage
        accountPrompt={
          request === null
            ? undefined
            : {
                email: invitee.email,
                isDismissed: invitee.promptDismissedAt !== null,
                request,
                zadostiOrigin,
              }
        }
        at={at}
        ballot={ballot}
        meeting={meeting}
        organiserName={organiserName}
        organiserParts={organiserParts}
        overview={overviewFor(meeting, invitee.email, organiserName, at, estimates)}
        status={meetingStatusFor(meeting, invitee.email)}
        toast={takeToast(context) ?? takeVoteConfirmed(context, meeting.key)}
        viewer={viewer}
      />,
      init,
    )
  }

  return renderMeeting
}

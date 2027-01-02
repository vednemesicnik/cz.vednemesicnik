import { createController } from 'remix/router'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import type { AskRequestStatus } from '../../accounts/request-status.server.ts'
import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import type { Calendar } from '../../calendar/calendar.server.ts'
import type { FreeBusy } from '../../calendar/free-busy.server.ts'
import { createMeetingCancellation } from '../../calendar/cancel-meeting.server.ts'
import { createDateChange } from '../../calendar/change-date.server.ts'
import { createDetailsChange } from '../../calendar/change-details.server.ts'
import {
  type ConfirmingCalendar,
  createDateConfirmation,
} from '../../calendar/confirm-date.server.ts'
import type { MeetingQueue } from '../../calendar/meeting-queue.server.ts'
import type { CalendarEventStore } from '../../data/calendar-events.server.ts'
import type { EventDeleteStore } from '../../data/event-delete.server.ts'
import type { EventDetailChangeStore } from '../../data/event-detail-changes.server.ts'
import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { LimitStore } from '../../data/limits.server.ts'
import type { MeetingStore } from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { OpenLinkStore } from '../../data/open-links.server.ts'
import type { PendingVoteStore } from '../../data/pending-votes.server.ts'
import type { UnreachedStore } from '../../data/unreached-guests.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import { now } from '../../domain/time.ts'
import { type Environment, sessionSecrets } from '../../environment.server.ts'
import type { GuestNews } from '../../mail/guest-news.server.ts'
import type { SendNotice } from '../../mail/send-notice.server.ts'
import { routes } from '../../routes.ts'
import { createEstimatesFor } from './calendar-estimates.ts'
import { createReadCalendar } from './calendar-reading.ts'
import { createCancelActions } from './cancel-meeting.ts'
import { createChangeDateActions } from './change-date.ts'
import { createConfirmActions } from './confirm-date.ts'
import { createAvailabilityAt } from './date-availability.ts'
import { createDismissAccountPromptAction } from './dismiss-account-prompt.ts'
import { createEditDetailsActions } from './edit-details.tsx'
import { createEditActions } from './edit-meeting.tsx'
import { createEmailSending, PAGE_LAST_START_MS } from '../../mail/email-sending.ts'
import { createExtendActions } from './extend-voting.ts'
import { createInviteActions } from './invite-people.tsx'
import { limitSecretOf } from './limit-key.ts'
import { createMeetingAccess } from './meeting-access.tsx'
import { createMeetingAvailabilityAction } from './meeting-availability.ts'
import { createNewAvailabilityAction } from './new-meeting-availability.ts'
import { createNewMeetingActions } from './new-meeting.tsx'
import { createPersonalLinkAction } from './open-personal-link.ts'
import { createOrganiserNameOf } from '../../mail/organiser-name.ts'
import { createRemindAction } from './remind.ts'
import { createRemoveInviteeActions } from './remove-invitee.ts'
import { createRenderChoice } from './render-choice.tsx'
import { createRenderMeeting } from './render-meeting.tsx'
import { createRenderVisitor } from './render-visitor.tsx'
import { createRenewOpenLinkActions } from './renew-open-link.ts'
import { createRequestLinkAction } from './request-link.ts'
import { createInviteeResolver } from './resolve-invitees.server.ts'
import { createDirectoryAction } from './search-directory.ts'
import { createSharedFormAction } from './shared-form.ts'
import { createSharedSendAction } from './shared-send.ts'
import { createShowAction } from './show-meeting.tsx'
import { createTurnOffOpenLinkActions } from './turn-off-open-link.ts'
import { createTurnOnOpenLinkActions } from './turn-on-open-link.ts'
import { createVoteActions } from './vote.ts'
import { createWhileVoting } from './while-voting.ts'

export type MeetingsDependencies = {
  /** Whether a guest's request for an account waits in Žádosti (`13d`). */
  askRequestStatus: AskRequestStatus
  /** The calendar a confirmed date becomes an event in (`14c`). */
  associationCalendar: ConfirmingCalendar
  calendar: Calendar
  calendarEvents: CalendarEventStore
  detailChanges: EventDetailChangeStore
  directory: Directory
  /** Without the `@`. */
  domain: string
  /** Which client a request comes from, for the limit per IP address. */
  environment: Environment
  eventDeletes: EventDeleteStore
  /** Who is free at a meeting's dates, as their own calendars say (`13a`). */
  freeBusy: FreeBusy
  guestCookie: GuestCookie
  guestLinks: GuestLinkStore
  /** The app's e-mails to guests about a confirmed meeting, which the jobs send by too. */
  guestNews: GuestNews
  invitableGroups: InvitableGroupStore
  limits: LimitStore
  /** The one the night's closing waits in too. */
  meetingQueue: MeetingQueue
  meetings: MeetingStore
  notices: NoticeStore
  openLinks: OpenLinkStore
  pendingVotes: PendingVoteStore
  people: PeopleStore
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
  unreachedGuests: UnreachedStore
  /** Where Žádosti is reached, for the link to ask for an account (`13b`). */
  zadostiOrigin: string
}

/**
 * Registers the actions of _Nová schůzka_ (`/new`) and of a meeting (`/m/{key}`), each from a file
 * of its own, and hands them what they need. Who an action lets in is its own check.
 */
export default function createMeetingsController({
  askRequestStatus,
  associationCalendar,
  calendar,
  calendarEvents,
  detailChanges,
  directory,
  domain,
  environment,
  eventDeletes,
  freeBusy,
  guestCookie,
  guestLinks,
  guestNews,
  invitableGroups,
  limits,
  meetingQueue: queue,
  meetings,
  notices,
  openLinks,
  origin,
  pendingVotes,
  people,
  reportError,
  sendNotice,
  unreachedGuests,
  zadostiOrigin,
}: MeetingsDependencies) {
  let confirmation = createDateConfirmation({
    associationCalendar,
    calendar,
    eventDeletes,
    events: calendarEvents,
    meetings,
    origin,
  })
  let cancellation = createMeetingCancellation({
    calendar,
    confirmation,
    eventDeletes,
    meetings,
    now,
    queue,
  })
  let dateChange = createDateChange({
    calendar,
    confirmation,
    eventDeletes,
    events: calendarEvents,
    meetings,
    now,
    queue,
  })
  let detailsChange = createDetailsChange({
    calendar,
    confirmation,
    detailChanges,
    eventDeletes,
    events: calendarEvents,
    meetings,
    now,
    origin,
    queue,
  })
  let formSecrets = sessionSecrets(environment)
  let limitSecret = limitSecretOf(formSecrets)

  let inviteeResolver = createInviteeResolver({
    directory,
    domain,
    invitableGroups,
    signedIn: people,
  })
  let organiserNameOf = createOrganiserNameOf({ people })
  let { endedLink, meetingAt, organisedAt, viewerFor, whoIsAt } = createMeetingAccess({
    guestCookie,
    guestLinks,
    meetings,
    organiserNameOf,
  })
  let readCalendar = createReadCalendar({ confirmation, guestNews, meetings })
  let { pastVoting, votingOrganisedAt } = createWhileVoting({
    confirmation,
    meetings,
    organisedAt,
    readCalendar,
  })
  let { deliver, sendInvitations } = createEmailSending({
    lastStartMs: PAGE_LAST_START_MS,
    notices,
    origin,
    reportError,
    sendNotice,
  })
  let renderMeeting = createRenderMeeting({
    askRequestStatus,
    estimatesFor: createEstimatesFor({ freeBusy }),
    meetings,
    notices,
    origin,
    unreachedGuests,
    zadostiOrigin,
  })
  let availabilityAt = createAvailabilityAt({ freeBusy })
  let renderVisitor = createRenderVisitor({ domain, formSecrets, organiserNameOf })
  let renderChoice = createRenderChoice({ domain })

  let { askCancel, cancel } = createCancelActions({
    cancellation,
    deliver,
    guestNews,
    meetings,
    organisedAt,
    renderMeeting,
  })

  let newMeeting = createNewMeetingActions({ domain, inviteeResolver, meetings, sendInvitations })
  let { edit, saveEdit } = createEditActions({
    confirmation,
    deliver,
    meetings,
    organisedAt,
    pastVoting,
    votingOrganisedAt,
  })
  let { editDetails, saveDetails } = createEditDetailsActions({
    detailsChange,
    guestNews,
    meetings,
    organisedAt,
    readCalendar,
  })
  let { invite, sendInvite } = createInviteActions({
    confirmation,
    domain,
    inviteeResolver,
    meetings,
    organisedAt,
    pastVoting,
    sendInvitations,
    votingOrganisedAt,
  })
  let { askSharedOn, sharedOn } = createTurnOnOpenLinkActions({
    openLinks,
    organisedAt,
    renderMeeting,
  })
  let { askSharedNew, sharedNew } = createRenewOpenLinkActions({
    openLinks,
    organisedAt,
    renderMeeting,
  })
  let { askSharedOff, sharedOff } = createTurnOffOpenLinkActions({
    openLinks,
    organisedAt,
    renderMeeting,
  })
  let { askExtend, extend } = createExtendActions({ meetings, organisedAt, renderMeeting })
  let { askConfirm, confirm } = createConfirmActions({
    associationCalendar,
    calendarEvents,
    confirmation,
    guestNews,
    meetings,
    organisedAt,
    renderMeeting,
  })
  let { askChangeDate, changeDate } = createChangeDateActions({
    dateChange,
    guestNews,
    meetings,
    organisedAt,
    renderMeeting,
  })
  let { askRemoveInvitee, removeInvitee } = createRemoveInviteeActions({
    meetings,
    organisedAt,
    renderMeeting,
  })

  let { editVote, vote } = createVoteActions({ meetings, renderMeeting, viewerFor })

  return createController(routes.meetings, {
    actions: {
      new: newMeeting.new,
      directory: createDirectoryAction({ directory, invitableGroups }),
      newAvailability: createNewAvailabilityAction({ availabilityAt, domain }),
      create: newMeeting.create,
      show: createShowAction({ readCalendar, renderChoice, renderMeeting, viewerFor }),
      edit,
      saveEdit,
      availability: createMeetingAvailabilityAction({ availabilityAt, meetingAt }),
      editDetails,
      saveDetails,
      invite,
      sendInvite,
      vote,
      dismissAccountPrompt: createDismissAccountPromptAction({ meetings, viewerFor }),
      editVote,
      openLink: createPersonalLinkAction({ domain, endedLink, guestCookie, guestLinks, meetingAt }),
      requestLink: createRequestLinkAction({
        environment,
        guestLinks,
        limits,
        limitSecret,
        meetingAt,
        notices,
        organiserNameOf,
        origin,
        renderChoice,
        reportError,
        sendNotice,
      }),
      sharedForm: createSharedFormAction({
        domain,
        guestCookie,
        meetingAt,
        openLinks,
        pendingVotes,
        renderVisitor,
        whoIsAt,
      }),
      sharedSend: createSharedSendAction({
        environment,
        formSecrets,
        limits,
        limitSecret,
        meetingAt,
        notices,
        openLinks,
        organiserNameOf,
        origin,
        pendingVotes,
        renderVisitor,
        reportError,
        sendNotice,
        whoIsAt,
      }),
      askSharedOn,
      sharedOn,
      askSharedNew,
      sharedNew,
      askSharedOff,
      sharedOff,
      remind: createRemindAction({ deliver, meetings, organisedAt }),
      askExtend,
      extend,
      askCancel,
      cancel,
      askChangeDate,
      changeDate,
      askConfirm,
      confirm,
      askRemoveInvitee,
      removeInvitee,
    },
  })
}

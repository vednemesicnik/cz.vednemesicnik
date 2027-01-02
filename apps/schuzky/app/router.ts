import { fileURLToPath } from 'node:url'
import { constants } from 'node:zlib'
import type { Database } from 'remix/data-table'
import { asyncContext } from 'remix/middleware/async-context'
import { Auth } from 'remix/middleware/auth'
import { compression } from 'remix/middleware/compression'
import { cop } from 'remix/middleware/cop'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import type { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { redirect } from 'remix/response/redirect'
import {
  createRouter,
  type Middleware,
  type MiddlewareContext,
  type RequestContext,
} from 'remix/router'
import { firstSegments, outsideSegments } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'
import { serveManual } from '@vednemesicnik/server-kit/middleware/serve-manual.server.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import { loadFailingJobs } from '@vednemesicnik/server-kit/jobs/failing-jobs.server.ts'
import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { AskRequestStatus } from './accounts/request-status.server.ts'
import createPortalWaitingController from './actions/api/portal/controller.ts'
import createHomeController from './actions/controller.tsx'
import createGoogleController from './actions/google/controller.tsx'
import createMeetingsController from './actions/meetings/controller.tsx'
import createAccountController from './actions/settings/account/controller.ts'
import createCalendarController from './actions/settings/calendar/controller.ts'
import createInvitableGroupsController from './actions/settings/invitable-groups/controller.ts'
import createJobsController from './actions/settings/jobs/controller.tsx'
import createSettingsController from './actions/settings/controller.tsx'
import { createRenderSettings } from './actions/settings/render-settings.tsx'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import type { Assets } from './assets.ts'
import { createGuestCookie } from './auth/guest-cookie.server.ts'
import { provideOrganising } from './auth/organiser.server.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
} from './auth/session.server.ts'
import { createGuestLinkStore } from './data/guest-links.server.ts'
import { nameInvitedPerson } from './data/invited-people.server.ts'
import { createInvitableGroupStore } from './data/invitable-groups.server.ts'
import { createLimitStore } from './data/limits.server.ts'
import { createCalendarEventStore } from './data/calendar-events.server.ts'
import { createEventDeleteStore } from './data/event-delete.server.ts'
import { createEventDetailChangeStore } from './data/event-detail-changes.server.ts'
import type { JobRunStore } from './data/job-runs.server.ts'
import { createMeetingStore } from './data/meetings.server.ts'
import { createNoticeStore } from './data/notices.server.ts'
import { createOpenLinkStore } from './data/open-links.server.ts'
import { createOrganiserGroupStore } from './data/organiser-groups.server.ts'
import { createPendingVoteStore } from './data/pending-votes.server.ts'
import { createUnreachedStore } from './data/unreached-guests.server.ts'
import { createAssociationCalendarStore } from './data/association-calendar.server.ts'
import type { ListCalendars } from './calendar/shared-calendars.server.ts'
import type { Calendar } from './calendar/calendar.server.ts'
import type { ConfirmingCalendar } from './calendar/confirm-date.server.ts'
import type { FreeBusy } from './calendar/free-busy.server.ts'
import type { MeetingQueue } from './calendar/meeting-queue.server.ts'
import type { Directory } from './directory/directory.server.ts'
import {
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
  portalCallers,
  zadostiOrigin,
} from './environment.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import type { GuestNews } from './mail/guest-news.server.ts'
import type { SendNotice } from './mail/send-notice.server.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { loadAccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import {
  isAdministrator,
  loadUser,
  signInRedirect,
  unauthorized,
} from './middleware/auth.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { markRequestStart } from './middleware/request-start.server.ts'
import { loadCurrentMeetings } from './middleware/current-meetings.server.ts'
import { SHARED_FORM_PATH } from './meetings/links.ts'
import { ADMINISTRATOR_FIELD } from './domain/settings-fields.ts'
import { now } from './domain/time.ts'
import { routes } from './routes.ts'

/* The app's `static/` folder, whichever directory the process was started in: the manual's. */
const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

/* A meeting's own paths, where a guest without a sign-in has forms: `/m/{key}/…`. */
const MEETING_FORM_PATH = /^\/m\/([A-Za-z0-9_-]{1,64})\/[^/]+$/

/* Where an open form asks by itself who is free: `/new/availability` and `/m/{key}/availability`. */
const AVAILABILITY_PATH = /^\/(?:new|m\/[A-Za-z0-9_-]{1,64})\/availability$/

/* Where a guest's page writes by itself that the nudge was put away. */
const ACCOUNT_PROMPT_PATH = /^\/m\/[A-Za-z0-9_-]{1,64}\/account-prompt$/

/**
 * The answer to a form whose CSRF token did not hold: a bare 403 for somebody signed in; for
 * anybody else a plain 401 to what a page asked by itself, the open link's form when it was that
 * form, the meeting's page when the form was a meeting's, since a guest has no sign-in to go back
 * to, and the sign-in page otherwise.
 */
function refusedForm(context: RequestContext): Response | Promise<Response> {
  if (context.get(Auth)?.ok === true) return new Response('Forbidden', { status: 403 })
  let path = context.url.pathname
  if (AVAILABILITY_PATH.test(path) || ACCOUNT_PROMPT_PATH.test(path)) return unauthorized()
  /* A visitor's form goes back to the link, which draws it again with a token. */
  if (SHARED_FORM_PATH.test(path)) return redirect(path, 303)
  let meeting = MEETING_FORM_PATH.exec(path)
  if (meeting !== null) {
    return redirect(routes.meetings.show.href({ key: meeting[1] ?? '' }), 303)
  }
  return signInRedirect(context)
}

/* Portál's question (`routes.api`) is another app's server: it reads its own capped body and
   carries no session, no sign-in and no CSRF token. */
const API_SEGMENTS = firstSegments(routes.api)

/** Runs `middleware` everywhere but the API's paths. */
function outsideApi<T extends Middleware<any>>(middleware: T): T {
  return outsideSegments(API_SEGMENTS, middleware)
}

/**
 * The context every controller sees. On the API's paths the parsed form, the session, the user
 * and the panel's data are not there, though the type says they are: `outsideApi()` takes their
 * middlewares out at runtime, and the API reads nothing of them.
 */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof formData>,
    ReturnType<typeof session>,
    ReturnType<typeof loadUser>,
    ReturnType<typeof loadCurrentMeetings>,
    ReturnType<typeof loadAccountStatus>,
    ReturnType<typeof loadFailingJobs>,
  ]
>

declare module 'remix' {
  // Only an interface merges with Remix's own `RouterTypes`; a type alias would clash with it.
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  /** The account the app calls Google's APIs as. */
  account: AppAccount
  /** Google's consent for `account`, or its fake. */
  accountConsent: AccountConsent
  /** Whether a request for an account waits in Žádosti, or its fake. */
  askRequestStatus: AskRequestStatus
  assets: Assets
  /** Google Calendar as `schuzky.app@` reaches it, or its fake. */
  calendar: Calendar
  /**
   * The membership service (`SCRIPT__Auth__Group_Membership`), or its fake, a listed group's name
   * recorded as it answers.
   */
  checkMembership: MembershipCheck
  database: Database
  /** The association's directory as `schuzky.app@` reads it, or its fake. */
  directory: Directory
  /**
   * The calendar confirmed meetings are written into: the one picked in Settings, and in the suite
   * and the fake app their own before the pick, which Settings does not show.
   */
  confirmingCalendar: ConfirmingCalendar
  /** The calendars shared with `schuzky.app@`, or their fake. */
  listCalendars: ListCalendars
  environment: Environment
  /** The suite's and the fake app's Google, in place of Google itself. */
  fakeGoogle?: FakeGoogle
  /** The reader of the members' free/busy over `calendar`. */
  freeBusy: FreeBusy
  /** The answers of `checkMembership`, kept in the process. */
  groupAnswers: GroupAnswers
  /** _Spustit teď_ of the background jobs. */
  jobRunner: JobRunner<JobKey>
  /** The runs of the background jobs. */
  jobRuns: JobRunStore
  /** The app's e-mails to guests about a confirmed meeting, which the jobs send by too. */
  guestNews: GuestNews
  /** Where the changes of one meeting's event wait for one another, the jobs' among them. */
  meetingQueue: MeetingQueue
  reportError?: ReportError
  /** The line the app's e-mails leave by, or its fake. */
  sendNotice: SendNotice
}

/** The app's router, on what `createSchuzky` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let { database, environment } = dependencies
  let origin = appOrigin(environment)
  let domain = authorizedDomain(environment)
  let signedInUntil = createSignedInUntilCookie(environment)
  let chooseAccount = createChooseAccountCookie(environment)
  let administrators = createAdministratorStore(database, { changeField: ADMINISTRATOR_FIELD })
  let people = createPeopleStore(database)
  let settingsChanges = createSettingsChangeStore(database)
  let groups = createOrganiserGroupStore(database)
  let meetings = createMeetingStore(database)
  let { checkMembership, groupAnswers } = dependencies
  let organising = { answers: groupAnswers, groups }

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a refusal and a static file included; Google's callbacks and the invitee search
     *     lose their query there, and a guest's link its token,
     *   - `markRequestStart()` right under it, so a page's e-mails count from the request's start,
     *   - `cop()` before anything that acts on a POST: a form sent from another site is refused
     *     by its `Sec-Fetch-Site`, else its `Origin`,
     *   - `compression()` above the files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `serveFavicons()`, `serveManual()` and `serveAssets()` — so a
     *     file request reaches no session and the manual sets no cookie; `serveAssets()` also
     *     leaves the assets in the context,
     *   - `asyncContext()` above `render()`, so every page drawn reaches its stylesheet and
     *     script entry, and before `csrf()`, so `<CsrfField />` reaches the token while the page
     *     is drawn,
     *   - `provideRunningVersion()` beside `render()`, for the version line in the panel's foot,
     *   - `formData()` before `csrf()`, which reads the token from the submitted body; a body
     *     that will not parse reads as an empty form, which `csrf()` then refuses, rather than
     *     a 500 reported for every bot that sends one,
     *   - `session()` before `loadUser()`, which reads who signed in out of it, and before
     *     `csrf()`, whose token lives in it,
     *   - `loadUser()` before `csrf()`, so a refused form can tell a lost sign-in apart,
     *   - `loadCurrentMeetings()` after `csrf()`, so a refused token costs no read, and after
     *     `loadUser()`, whose user it reads the meetings of,
     *   - `loadAccountStatus()` and `loadFailingJobs()` beside it, for the banners over the
     *     administrators' screens.
     *
     * Every page runs with the session, a guest's too: their forms' CSRF token and their toasts
     * live in an anonymous session beside the meeting cookie, which alone says who they are. The
     * API (`/api/…`) runs without it, from `formData()` on (`outsideApi()`): it sets no cookie,
     * reads its own body and is proved by its signature, not by a token.
     */
    middleware: [
      logRequests(),
      markRequestStart(),
      cop(),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      serveFavicons(),
      serveManual(STATIC_DIR),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
      provideRunningVersion(runningVersion(environment, 'schuzky')),
      outsideApi(formData({ suppressErrors: true })),
      outsideApi(session(createSessionCookie(environment), createSessionStorage(database))),
      outsideApi(loadUser({ administrators, people }, { origin, signedInUntil })),
      outsideApi(provideOrganising(organising)),
      outsideApi(
        csrf({
          // Behind a TLS-terminating proxy the request's own URL says `http:`.
          origin,
          /* A form sent after the session ended has lost its token with it: somebody not signed
           in is sent back where they can start again rather than shown a bare 403. */
          onError: (_reason, context) => refusedForm(context as RequestContext),
        }),
      ),
      outsideApi(loadCurrentMeetings(meetings)),
      outsideApi(loadAccountStatus(dependencies.account, isAdministrator)),
      outsideApi(
        loadFailingJobs(dependencies.jobRuns, {
          now,
          watchedBy: (context) => (isAdministrator(context) ? JOBS : []),
        }),
      ),
    ],
  })

  router.map(routes, createHomeController({ chooseAccount, domain, meetings, signedInUntil }))
  router.map(
    routes.api.portal,
    createPortalWaitingController({
      callers: portalCallers(environment),
      meetings,
      now,
      origin,
      people,
    }),
  )
  router.map(
    routes.google,
    createGoogleController({
      chooseAccount,
      credentials: googleCredentials(environment),
      domain,
      fake: dependencies.fakeGoogle,
      nameInvited: (email, name) => nameInvitedPerson(database, email, name),
      organising,
      origin,
      people,
      signedInUntil,
    }),
  )
  let invitableGroups = createInvitableGroupStore(database)
  router.map(
    routes.meetings,
    createMeetingsController({
      askRequestStatus: dependencies.askRequestStatus,
      associationCalendar: dependencies.confirmingCalendar,
      calendar: dependencies.calendar,
      calendarEvents: createCalendarEventStore(database),
      detailChanges: createEventDetailChangeStore(database),
      directory: dependencies.directory,
      domain,
      environment,
      eventDeletes: createEventDeleteStore(database),
      freeBusy: dependencies.freeBusy,
      guestCookie: createGuestCookie(environment),
      guestLinks: createGuestLinkStore(database),
      guestNews: dependencies.guestNews,
      invitableGroups,
      limits: createLimitStore(database),
      meetingQueue: dependencies.meetingQueue,
      meetings,
      notices: createNoticeStore(database),
      openLinks: createOpenLinkStore(database),
      origin,
      pendingVotes: createPendingVoteStore(database),
      reportError: dependencies.reportError ?? ignoreErrors,
      sendNotice: dependencies.sendNotice,
      unreachedGuests: createUnreachedStore(database),
      zadostiOrigin: zadostiOrigin(environment),
      people,
    }),
  )
  let associationCalendar = createAssociationCalendarStore(database)
  let renderSettings = createRenderSettings({
    account: dependencies.account,
    administrators,
    associationCalendar,
    domain,
    groups,
    invitableGroups,
    jobRuns: dependencies.jobRuns,
    settingsChanges,
  })
  router.map(
    routes.settings,
    createSettingsController({
      administrators,
      associationCalendar,
      checkMembership,
      domain,
      groups,
      renderSettings,
      settingsChanges,
    }),
  )
  router.map(
    routes.settings.invitableGroups,
    createInvitableGroupsController({
      account: dependencies.account,
      directory: dependencies.directory,
      domain,
      invitableGroups,
      renderSettings,
    }),
  )
  router.map(
    routes.settings.account,
    createAccountController({
      account: dependencies.account,
      consent: dependencies.accountConsent,
    }),
  )
  router.map(
    routes.settings.calendar,
    createCalendarController({
      account: dependencies.account,
      associationCalendar,
      listCalendars: dependencies.listCalendars,
      renderSettings,
    }),
  )
  router.map(
    routes.settings.jobs,
    createJobsController({ runner: dependencies.jobRunner, runs: dependencies.jobRuns }),
  )

  return router
}

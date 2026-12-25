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
import { createRouter, type MiddlewareContext, type RequestContext } from 'remix/router'
import {
  createMailer,
  type Mailer,
  mailerUnavailable,
} from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'
import { serveManual } from '@vednemesicnik/server-kit/middleware/serve-manual.server.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'

import createAdminController from './actions/admin/controller.tsx'
import createGoogleController from './actions/admin/google/controller.tsx'
import createRequestsController from './actions/admin/requests/controller.tsx'
import createAccountController from './actions/admin/settings/account/controller.ts'
import { loadAccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import type { ConnectedAccount } from './google/app-account.server.ts'
import createSettingsController from './actions/admin/settings/controller.tsx'
import createStatusController from './actions/api/controller.ts'
import createPortalWaitingController from './actions/api/portal/controller.ts'
import type { Assets } from './assets.ts'
import { createApplicant } from './actions/form/account/applicant.server.tsx'
import createRequestController from './actions/form/account/controller.tsx'
import createDonationsController from './actions/admin/donations/controller.tsx'
import createEnrolmentsController from './actions/admin/enrolments/controller.ts'
import { createEnrolmentPages } from './actions/admin/enrolments/pages.tsx'
import { createFindWaitingEnrolment } from './actions/admin/enrolments/waiting-enrolment.ts'
import { createDecideRequest } from './actions/admin/requests/decide-request.ts'
import { createDecisionQueue } from './actions/admin/requests/decision-queue.ts'
import { createDecisionSender } from './actions/admin/requests/decision-sender.ts'
import { createResendAdmissionMail } from './actions/admin/memberships/resend-admission-mail.ts'
import createMembershipsController from './actions/admin/memberships/controller.tsx'
import { createMembershipPages } from './actions/admin/memberships/pages.tsx'
import { createDonationPages } from './actions/admin/donations/pages.tsx'
import { createRequestAccess } from './actions/admin/requests/request-access.tsx'
import createDonationFormController from './actions/form/donation/controller.tsx'
import { createDonor } from './actions/form/donation/donor.server.tsx'
import createEnrolmentFormController from './actions/form/enrolment/controller.tsx'
import { createEnrollee } from './actions/form/enrolment/enrollee.server.tsx'
import createMembershipFormController from './actions/form/membership/controller.tsx'
import { createCandidate } from './actions/form/membership/candidate.server.tsx'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { isUnreleased } from '@vednemesicnik/server-kit/environment.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { createAccess } from './auth/access.server.ts'
import {
  ACCOUNT_COOKIE,
  createRequestCookie,
  DONATION_COOKIE,
  ENROLMENT_COOKIE,
  MEMBERSHIP_COOKIE,
} from './auth/request-cookie.server.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
} from './auth/session.server.ts'
import { createDonationStore } from './data/donations.server.ts'
import { createEnrolmentStore } from './data/enrolments.server.ts'
import { createKindGroupStore } from './data/kind-groups.server.ts'
import { createLimitStore } from './data/limits.server.ts'
import { createMembershipStore } from './data/memberships.server.ts'
import { createMembershipAdmissions } from './membership/membership-admissions.server.ts'
import { createPersonStore } from './data/people.server.ts'
import { createRequestStore } from './data/requests.server.ts'
import type { ScanFiles } from './data/scan-files.server.ts'
import {
  ENROLMENT_KIND,
  MEMBERSHIP_KIND,
  type RequestKind,
  requestKinds,
} from './domain/request-kinds.ts'
import { now } from './domain/time.ts'
import {
  adminEmail,
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
  mailSendEndpoint,
  membershipEndpoint,
  portalCallers,
  publicMailPerDay,
  registerIds,
  rosterSource,
  sessionSecrets,
  statusCallers,
} from './environment.server.ts'
import { outsideOwnBodies } from './middleware/outside-api.server.ts'
import { withSession } from './middleware/sessionless.server.ts'
import { isAdministrator, loadPerson, signInRedirect } from './middleware/auth.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { createRoster, type Roster, rosterUnavailable } from './roster/roster.server.ts'
import { routes } from './routes.ts'

/* The app's `static/` folder, whichever directory the process was started in: the manual's. */
const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

/**
 * The context every controller sees. On the public forms and the API the session, the sign-in
 * and CSRF are not there, though the type says they are: `withSession()` takes their middlewares
 * out at runtime, and those pages read nothing of them. On the API's paths (the status API, Portál's
 * question) the parsed form is not there either (`outsideOwnBodies()`), nor where a signed
 * declaration is uploaded: both read their own body.
 */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof formData>,
    ReturnType<typeof session>,
    ReturnType<typeof loadPerson>,
  ]
>

declare module 'remix' {
  // Only an interface merges with Remix's own `RouterTypes`; a type alias would clash with it.
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  assets: Assets
  /** The account an admission is filed as, or `null` where no application for membership is taken. */
  connectedAccount: ConnectedAccount | null
  database: Database
  environment: Environment
  /** The suite's and the fake app's Google, in place of Google itself. */
  fakeGoogle?: FakeGoogle
  /** The suite's and the fake app's kinds of request, in place of what `requestKinds` lists. */
  kinds?: readonly RequestKind[]
  /** The suite's and the fake app's mail service, in place of `zadosti@`'s. */
  mailer?: Mailer
  /** The suite's and the fake app's membership script, in place of the deployed one. */
  membership?: MembershipCheck
  reportError?: ReportError
  /** The suite's and the fake app's roster, in place of Publikace's. */
  roster?: Roster
  /** Where the signed declarations are kept. */
  scanFiles: ScanFiles
}

/** The app's router, on the assets, the database and the configuration `createZadosti` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let { database, environment } = dependencies
  let origin = appOrigin(environment)
  let signedInUntil = createSignedInUntilCookie(environment)
  let chooseAccount = createChooseAccountCookie(environment)
  let domain = authorizedDomain(environment)
  let endpoint = mailSendEndpoint(environment)
  let mailer =
    dependencies.mailer ?? (endpoint === null ? mailerUnavailable : createMailer(endpoint))
  let source = rosterSource(environment)
  let kinds =
    dependencies.kinds ??
    requestKinds({ hasMembership: isUnreleased(environment), hasRoster: source !== null })
  let people = createPersonStore(database)
  let kindGroups = createKindGroupStore(database)
  let script = membershipEndpoint(environment)
  /* Whether a group can be asked about at all: without the script Settings sets none (`20f`). */
  let isMembershipConnected = dependencies.membership !== undefined || script !== null
  let answers = createGroupAnswers(
    dependencies.membership ??
      (script === null
        ? membershipUnavailable
        : createMembershipCheck(script, { reportError: dependencies.reportError })),
    now,
  )
  let access = createAccess({
    administratorEmail: adminEmail(environment),
    answers,
    groups: () => kindGroups.all(),
    kinds,
  })

  let appAccount = dependencies.connectedAccount?.account ?? null

  /** The administrator, once an application can come: before that nothing rests on the account. */
  async function isToldOfAccount(context: Pick<RequestContext, 'get'>): Promise<boolean> {
    return isAdministrator(context) && (await kindGroups.all()).has(MEMBERSHIP_KIND.id)
  }

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a refusal and a static file included; Google's callback loses its query there,
     *   - `cop()` before anything that acts on a POST: a form sent from another site is refused
     *     by its `Sec-Fetch-Site`, else its `Origin`; the applicant's pages have no session to
     *     hold a CSRF token, and the administrators' pages check theirs below as well,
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
     *   - `formData()` before `csrf()`, which reads the token from the submitted body, and never
     *     on the API (the status API, Portál's question) and the upload of a signed declaration,
     *     which read their own body under their own cap (`outside-api.server.ts`); a body that will not parse reads as an empty form, refused
     *     as one sent empty is, rather than a 500 reported for every bot that sends one,
     *   - `session()` before `loadPerson()`, which reads who signed in out of it, and
     *     before `csrf()`, whose token lives in it,
     *   - `loadPerson()` before `csrf()`, so a refused form can tell a lost sign-in apart, and
     *     before `loadAccountStatus()`, which tells the administrator alone.
     *
     * The session, the sign-in and CSRF run everywhere but the public forms under `/form` and the
     * API under `/api` (`sessionless.server.ts`).
     */
    middleware: [
      logRequests(),
      cop(),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      serveFavicons(),
      serveManual(STATIC_DIR),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
      provideRunningVersion(runningVersion(environment, 'zadosti')),
      outsideOwnBodies(formData({ suppressErrors: true })),
      withSession(session(createSessionCookie(environment), createSessionStorage(database))),
      withSession(loadPerson({ access, people }, { origin, signedInUntil })),
      withSession(
        csrf({
          // Behind a TLS-terminating proxy the request's own URL says `http:`.
          origin,
          /* A form sent after the sign-in ended has lost its token with it: somebody no longer
             signed in is sent to sign in again rather than shown a bare 403. */
          onError: (_reason, context) =>
            context.get(Auth)?.ok === true
              ? new Response('Forbidden', { status: 403 })
              : signInRedirect(context as RequestContext),
        }),
      ),
      ...(appAccount === null ? [] : [withSession(loadAccountStatus(appAccount, isToldOfAccount))]),
    ],
  })

  let requests = createRequestStore(database)
  let donations = createDonationStore(database)
  let enrolments = createEnrolmentStore(database)
  let codeFlow = {
    environment,
    formSecrets: sessionSecrets(environment),
    limits: createLimitStore(database),
    mailer,
    mailPerDay: publicMailPerDay(environment),
    requests,
  }
  let applicant = createApplicant({
    ...codeFlow,
    adminEmail: adminEmail(environment),
    cookie: createRequestCookie(environment, ACCOUNT_COOKIE),
    domain,
    origin,
  })
  router.map(routes.form.account, createRequestController(applicant))
  let donor = createDonor({
    ...codeFlow,
    cookie: createRequestCookie(environment, DONATION_COOKIE),
    domain,
    donations,
    kindGroups,
    origin,
  })
  router.map(routes.form.donation, createDonationFormController(donor))
  let enrollee = createEnrollee({
    ...codeFlow,
    cookie: createRequestCookie(environment, ENROLMENT_COOKIE),
    domain,
    enrolments,
    isTaken: kinds.includes(ENROLMENT_KIND),
    kindGroups,
    origin,
  })
  router.map(routes.form.enrolment, createEnrolmentFormController(enrollee))
  let memberships = createMembershipStore(database)
  let candidate = createCandidate({
    ...codeFlow,
    cookie: createRequestCookie(environment, MEMBERSHIP_COOKIE),
    domain,
    isTaken: kinds.includes(MEMBERSHIP_KIND),
    kindGroups,
    memberships,
    origin,
    reportError: dependencies.reportError ?? ignoreErrors,
    scanFiles: dependencies.scanFiles,
  })
  router.map(routes.form.membership, createMembershipFormController(candidate))
  router.map(routes.api, createStatusController({ callers: statusCallers(environment), requests }))
  router.map(
    routes.api.portal,
    createPortalWaitingController({
      access,
      callers: portalCallers(environment),
      kinds,
      origin,
      requests,
    }),
  )
  router.map(routes.admin, createAdminController({ chooseAccount, domain, signedInUntil }))
  router.map(
    routes.admin.settings,
    createSettingsController({
      account: appAccount,
      adminEmail: adminEmail(environment),
      answers,
      domain,
      isMembershipConnected,
      kindGroups,
      kinds,
      requests,
    }),
  )
  if (dependencies.connectedAccount !== null) {
    let { account, consent } = dependencies.connectedAccount
    router.map(routes.admin.settings.account, createAccountController(account, consent))
  }
  let requestAccess = createRequestAccess({ kinds, requests })
  let donationPages = createDonationPages({
    access: requestAccess,
    domain,
    donations,
    kindGroups,
    requests,
  })
  let enrolmentPages = createEnrolmentPages({
    access: requestAccess,
    enrolments,
    kindGroups,
    requests,
    rosterHref: source === null ? null : `${source.origin}/newsroom`,
  })
  let admissions = createMembershipAdmissions({
    connectedAccount: dependencies.connectedAccount,
    database,
    domain,
    mailer,
    memberships,
    registerIds: dependencies.connectedAccount === null ? null : registerIds(environment),
    reportError: dependencies.reportError ?? ignoreErrors,
    requests,
    scanFiles: dependencies.scanFiles,
  })
  let oneAdmissionAtATime = createDecisionQueue()
  let membershipPages = createMembershipPages({
    access: requestAccess,
    adminEmail: adminEmail(environment),
    admissions,
    kindGroups,
    memberships,
    requests,
  })
  let sendDecision = createDecisionSender({
    adminEmail: adminEmail(environment),
    domain,
    enrolments,
    mailer,
    requests,
  })
  let decide = createDecideRequest({ access: requestAccess, requests, sendDecision })
  let oneEnrolmentDecisionAtATime = createDecisionQueue()
  router.map(
    routes.admin.requests,
    createRequestsController({
      access: requestAccess,
      adminEmail: adminEmail(environment),
      decide,
      domain,
      donationPages,
      enrolmentPages,
      enrolments,
      kinds,
      membershipPages,
      oneDecisionAtATime: oneEnrolmentDecisionAtATime,
      requests,
      resendAdmissionMail: createResendAdmissionMail({
        admissions,
        oneDecisionAtATime: oneAdmissionAtATime,
        requests,
      }),
      sendDecision,
    }),
  )
  router.map(
    routes.admin.enrolments,
    createEnrolmentsController({
      decide,
      enrolments,
      findWaiting: createFindWaitingEnrolment({ access: requestAccess, enrolments }),
      oneDecisionAtATime: oneEnrolmentDecisionAtATime,
      pages: enrolmentPages,
      roster:
        dependencies.roster ??
        (source === null
          ? rosterUnavailable
          : createRoster({ now, reportError: dependencies.reportError, source })),
    }),
  )
  router.map(
    routes.admin.donations,
    createDonationsController({
      access: requestAccess,
      domain,
      donations,
      mailer,
      pages: donationPages,
      requests,
    }),
  )
  router.map(
    routes.admin.memberships,
    createMembershipsController({
      access: requestAccess,
      admissions,
      memberships,
      oneDecisionAtATime: oneAdmissionAtATime,
      pages: membershipPages,
      reportError: dependencies.reportError ?? ignoreErrors,
      scanFiles: dependencies.scanFiles,
    }),
  )
  router.map(
    routes.admin.google,
    createGoogleController({
      access,
      chooseAccount,
      credentials: googleCredentials(environment),
      domain,
      fake: dependencies.fakeGoogle,
      origin,
      people,
      signedInUntil,
    }),
  )

  return router
}

import { fileURLToPath } from 'node:url'
import { constants } from 'node:zlib'
import type { Database } from 'remix/data-table'
import { asyncContext } from 'remix/middleware/async-context'
import { compression } from 'remix/middleware/compression'
import { Auth } from 'remix/middleware/auth'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import type { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { createRouter, type MiddlewareContext, type RequestContext } from 'remix/router'

import createAuthController from './actions/auth/controller.tsx'
import createGoogleController from './actions/auth/google/controller.tsx'
import createHomeController from './actions/controller.tsx'
import createNewsroomController from './actions/newsroom/controller.tsx'
import createActivityOverviewController from './actions/newsroom/activity/controller.ts'
import createRolesController from './actions/newsroom/roles/controller.ts'
import createProofreadingController from './actions/proofreading/controller.tsx'
import createIssuesController from './actions/issues/controller.tsx'
import createApprovalsController from './actions/api/approvals/controller.ts'
import createArticleCommentsController from './actions/api/article-comments/controller.ts'
import createPrintHandoffController from './actions/api/print-handoff/controller.ts'
import createArtworkRepliesController from './actions/api/artwork-replies/controller.ts'
import createPortalWaitingController from './actions/api/portal/controller.ts'
import createWebController from './actions/api/web/controller.ts'
import createZadostiController from './actions/api/zadosti/controller.ts'
import createActivityController from './actions/links/activity/controller.ts'
import createArtworksController from './actions/links/artworks/controller.tsx'
import createLinksController from './actions/links/controller.tsx'
import createReviewController from './actions/review/controller.tsx'
import createDriveAccountController from './actions/settings/account/controller.tsx'
import createSettingsController from './actions/settings/controller.tsx'
import createJobsController from './actions/settings/jobs/controller.tsx'
import type { Assets } from './assets.ts'
import { type AccessRechecks, createAccessRechecks } from './auth/access-rechecks.server.ts'
import { createEditorStanding } from './auth/editor-standing.server.ts'
import { createProofreaderStanding } from './auth/proofreader-standing.server.ts'
import {
  activityLinkSecret,
  appOrigin,
  articleTemplateDocumentId,
  authorizedDomain,
  driveAccountEmail,
  driveTokenKey,
  type Environment,
  googleCredentials,
  type GoogleCredentials,
  issuesFolderId,
  jobStartEndpoints,
  mailSendEndpoint,
  portalCallers,
  publicMailPerDay,
  registrySpreadsheetId,
  scriptJobAccount,
  scriptTokenAudiences,
  webCallers,
  zadostiCallers,
} from './auth/environment.server.ts'
import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { firstSegments, outsideSegments } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import {
  createIdentityTokenVerifier,
  type IdentityTokenVerifier,
} from './auth/identity-token.server.ts'
import { createPortalAnswers, createRecordingCheck } from './auth/membership.server.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSignedInUntilCookie,
} from './auth/session.server.ts'
import { createAccessDirectory } from './data/access.server.ts'
import { createActivityRoundStore } from './data/activity-rounds.server.ts'
import { createAnswerStore } from './data/answers.server.ts'
import { createArticleStore } from './data/articles.server.ts'
import { createGroupStore } from './data/artwork-groups.server.ts'
import { createArtworkStore } from './data/artworks.server.ts'
import { createDriveAccountStore } from './data/drive-account.server.ts'
import { createIssueStore } from './data/issues.server.ts'
import { createJobRunStore } from './data/job-runs.server.ts'
import { createLinkStore } from './data/links.server.ts'
import { createArticleCommentsStore } from './data/article-comments.server.ts'
import { createPrintHandoffStore } from './data/print-handoff.server.ts'
import { createEnrolmentStore } from './data/enrolments.server.ts'
import { createActivityOverviewStore } from './data/activity-overview.server.ts'
import { createRosterRoleStore } from './data/roster-roles.server.ts'
import { createRosterStore } from './data/roster.server.ts'
import { createSuggestionStore } from './data/suggestions.server.ts'
import { createProofreadersStore } from './data/proofreaders.server.ts'
import { createRecordStore } from './data/record.server.ts'
import { createPublicMailLog } from './data/public-mail.server.ts'
import { createSqliteSessionStorage } from './data/session-storage.server.ts'
import { DEFAULT_PUBLIC_MAIL_PER_DAY } from './domain/artwork.ts'
import type { AppJobKey } from './domain/jobs.ts'
import { now } from './domain/time.ts'
import { createDriveToken, type DriveToken } from './drive/access-token.server.ts'
import { createArticleFiles } from './drive/article-files.server.ts'
import type { ArticleSetup } from './drive/article-setup.server.ts'
import { createArtworkFiles } from './drive/artwork-files.server.ts'
import type { ArtworksSetup } from './drive/artworks-setup.server.ts'
import { createDriveTrust, type DriveTrust } from './drive/drive-trust.server.ts'
import { createDriveFolders, type DriveFolders } from './drive/folders.server.ts'
import type { IssueFixSetup } from './drive/issue-setup.server.ts'
import { createIssueFiles } from './drive/issue-files.server.ts'
import type { RecordQueue } from './drive/record-queue.server.ts'
import { createRecordSheets } from './drive/sheets.server.ts'
import { createAppJobRunner } from './jobs/app-job-runner.server.ts'
import { createJobStarter, type JobStarter } from './jobs/job-starter.server.ts'
import {
  createMailer,
  type Mailer,
  mailerUnavailable,
} from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { loadAccess } from './middleware/access.server.ts'
import { loadArticles } from './middleware/articles.server.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'
import { serveManual } from '@vednemesicnik/server-kit/middleware/serve-manual.server.ts'
import { loadAuth, signInRedirect } from './middleware/auth.server.ts'
import { loadDriveAccount } from './middleware/drive-account.server.ts'
import { loadFailingJobs } from './middleware/failing-jobs.server.ts'
import { loadIssues } from './middleware/issues.server.ts'
import { loadProofreadingCount } from './middleware/proofreading-count.server.ts'
import { loadReviewCount } from './middleware/review-count.server.ts'
import { publicLinkHeaders, skipWithoutSession } from './middleware/public-link.server.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { loadActivityOverview } from './middleware/activity-overview.server.ts'
import { loadRoster, loadRosterRoles } from './middleware/roster.server.ts'
import { loadSuggestionCount, loadSuggestions } from './middleware/suggestions.server.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'
import { takeToasts } from './middleware/toasts.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { routes } from './routes.ts'

/* The app's `static/` folder, whichever directory the process was started in: the manual's. */
const STATIC_DIR = fileURLToPath(new URL('../static', import.meta.url))

/**
 * The context every controller sees. Exported for the type alone: building a router opens
 * nothing by itself, but `createPublikace` and the tests are the ones that decide on which database.
 *
 * Under `/l/` and `/api/` the session, the sign-in and the toasts are not there, though the type
 * says they are: `skipWithoutSession()` takes their middlewares out at runtime. A controller for
 * those addresses reads only what it loads itself, as the links controller does.
 */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof formData>,
    ReturnType<typeof session>,
    ReturnType<typeof loadAccess>,
    ReturnType<typeof loadDriveAccount>,
    ReturnType<typeof loadIssues>,
    ReturnType<typeof loadArticles>,
    ReturnType<typeof loadActivityOverview>,
    ReturnType<typeof loadRoster>,
    ReturnType<typeof loadRosterRoles>,
    ReturnType<typeof loadSuggestions>,
    ReturnType<typeof loadAuth>,
    ReturnType<typeof loadReviewCount>,
    ReturnType<typeof loadSuggestionCount>,
    ReturnType<typeof loadFailingJobs>,
    ReturnType<typeof takeToasts>,
  ]
>

declare module 'remix' {
  // Only an interface merges with Remix's own `RouterTypes`; a type alias would clash with it.
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  /**
   * The answers about access asked in the background, one store for the process:
   * `createPublikace` and the suite hand in the one whose `idle()` they wait for before the
   * database closes. Defaults to one of its own.
   */
  accessRechecks?: AccessRechecks
  /** The asset server and the addresses every page links to. */
  assets: Assets
  /** Asks about a group. Defaults to the configured service. */
  checkMembership?: MembershipCheck
  database: Database
  /** Without the `@`. Defaults to `AUTHORIZED_DOMAIN`. */
  domain?: string
  /** The only account accepted as the app's account on Drive. Defaults to `DRIVE_ACCOUNT_EMAIL`. */
  driveAccountEmail?: string
  /**
   * The Drive access token every setup shares, one for the process: `createPublikace` hands the
   * same one to the startup, the router and the record queue. Defaults to one of its own.
   */
  driveToken?: DriveToken
  /**
   * What Drive said a moment ago, which every setup built from one record shares. Defaults to one
   * of its own; the fake app hands in one it can empty.
   */
  driveTrust?: DriveTrust
  /** Encrypts the Drive token. Defaults to `DRIVE_TOKEN_KEY`. */
  driveTokenKey?: Buffer
  /** The variables the app was started with; every default below is read from it. */
  environment: Environment
  /** Every call to Google's token endpoint and to Drive. Defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch
  /** The OAuth client the Drive token is exchanged with. Defaults to `GOOGLE_CLIENT_ID`/`_SECRET`. */
  googleCredentials?: GoogleCredentials | null
  /** The folder that holds every issue. Defaults to `ISSUES_FOLDER_ID`. */
  issuesFolderId?: string
  /** Sends the welcome e-mails and the consent requests. Defaults to the Mailer of `publikace@`. */
  mailer?: Mailer
  /** The cap on e-mails public pages start in a day. Defaults to `PUBLIC_MAIL_PER_DAY`. */
  mailPerDay?: number
  /**
   * The membership service's answers for what Portál asks, one store for the process:
   * `createPublikace` and the suite hand in the one whose `idle()` they wait for before the
   * database closes. Defaults to one of its own.
   */
  portalAnswers?: GroupAnswers
  /** The Registr the record queue writes its list into. Defaults to `REGISTRY_SPREADSHEET_ID`. */
  registrySpreadsheetId?: string
  /** The host's error tracking. Defaults to none: the log line alone. */
  reportError?: ReportError
  /** The Doc every article is copied from. Defaults to `ARTICLE_TEMPLATE_DOCUMENT_ID`. */
  templateId?: string
  /** The account the background jobs run as. Defaults to `SCRIPT_JOB_ACCOUNT`. */
  jobAccount?: string
  /** Checks a call from a background job. Defaults to Google's keys on `fetch`. */
  verifyJobToken?: IdentityTokenVerifier
  /**
   * Runs the app's own jobs, one for the process: `createPublikace` and the suite hand in the one
   * they stop before the database closes. Defaults to one of its own.
   */
  jobRunner?: JobRunner<AppJobKey>
  /**
   * _Spustit teď_ of a job in Apps Script. Defaults to the `doPost` of each in
   * `GAS_<JOB>_URL`/`_SECRET`.
   */
  jobStarter?: JobStarter
}

/** What a setup reads; the assets serve pages only. */
export type SetupDependencies = Omit<AppDependencies, 'assets'>

function defaultMailer(environment: Environment): Mailer {
  let endpoint = mailSendEndpoint(environment)
  return endpoint === null ? mailerUnavailable : createMailer(endpoint)
}

const driveTokens = new WeakMap<SetupDependencies, DriveToken>()

/**
 * The Drive access token `driveToken` names, or else one per dependencies record, so the setups
 * built from one record share it and the `fetch` that drops it on a `401` belongs to the token
 * their calls carry.
 */
function driveTokenOf(dependencies: SetupDependencies): DriveToken {
  if (dependencies.driveToken !== undefined) return dependencies.driveToken
  let drive = driveTokens.get(dependencies)
  if (drive === undefined) {
    drive = createDefaultDriveToken(dependencies)
    driveTokens.set(dependencies, drive)
  }
  return drive
}

const driveTrusts = new WeakMap<SetupDependencies, DriveTrust>()

/** The trust `driveTrust` names, or else one per dependencies record, as the token is. */
function driveTrustOf(dependencies: SetupDependencies): DriveTrust {
  if (dependencies.driveTrust !== undefined) return dependencies.driveTrust
  let trust = driveTrusts.get(dependencies)
  if (trust === undefined) {
    trust = createDriveTrust({ now })
    driveTrusts.set(dependencies, trust)
  }
  return trust
}

/** Folders on Drive whose every answer about a folder reaches the trust. */
function recordedFolders(
  dependencies: SetupDependencies,
  accessToken: string,
  fetch: typeof globalThis.fetch,
): DriveFolders {
  return driveTrustOf(dependencies).recording(createDriveFolders({ accessToken, fetch }))
}

/** A Drive access token on the dependencies' database, OAuth client and `fetch`. */
export function createDefaultDriveToken(dependencies: SetupDependencies): DriveToken {
  let reportError = dependencies.reportError ?? ignoreErrors
  return createDriveToken({
    credentials:
      dependencies.googleCredentials === undefined
        ? googleCredentials(dependencies.environment)
        : dependencies.googleCredentials,
    fetch: dependencies.fetch ?? globalThis.fetch,
    store: createDriveAccountStore(
      dependencies.database,
      dependencies.driveTokenKey ?? driveTokenKey(dependencies.environment),
      reportError,
    ),
  })
}

/**
 * How an article is made, on the app's database. `createPublikace` builds one too, for the
 * cleanup it runs before the first request.
 */
export function createArticleSetup(dependencies: SetupDependencies): ArticleSetup {
  let drive = driveTokenOf(dependencies)
  let reportError = dependencies.reportError ?? ignoreErrors
  return {
    articles: createArticleStore(dependencies.database),
    files: (accessToken) => createArticleFiles({ accessToken, fetch: drive.fetch }),
    folders: (accessToken) => recordedFolders(dependencies, accessToken, drive.fetch),
    issues: createIssueStore(dependencies.database),
    links: createLinkStore(dependencies.database),
    mailLog: createPublicMailLog(dependencies.database),
    mailPerDay:
      dependencies.mailPerDay ??
      publicMailPerDay(dependencies.environment, DEFAULT_PUBLIC_MAIL_PER_DAY),
    mailer: dependencies.mailer ?? defaultMailer(dependencies.environment),
    now,
    origin: appOrigin(dependencies.environment),
    reportError,
    templateId: dependencies.templateId ?? articleTemplateDocumentId(dependencies.environment),
    token: drive.token,
    trust: driveTrustOf(dependencies),
  }
}

/**
 * How artworks are uploaded and sent, on the app's database, with the same Drive account and
 * Mailer as an article. `createPublikace` builds one too, for the cleanup it runs before the
 * first request.
 */
export function createArtworksSetup(
  dependencies: SetupDependencies,
  articleSetup: ArticleSetup = createArticleSetup(dependencies),
): ArtworksSetup {
  let drive = driveTokenOf(dependencies)
  return {
    articles: articleSetup.articles,
    artworks: createArtworkStore(dependencies.database),
    files: (accessToken) => createArtworkFiles({ accessToken, fetch: drive.fetch }),
    folders: (accessToken) => recordedFolders(dependencies, accessToken, drive.fetch),
    groups: createGroupStore(dependencies.database),
    issues: articleSetup.issues,
    links: articleSetup.links,
    mailLog: articleSetup.mailLog,
    mailPerDay: articleSetup.mailPerDay,
    mailer: articleSetup.mailer,
    now,
    reportError: articleSetup.reportError,
    token: drive.token,
    trust: articleSetup.trust,
  }
}

/**
 * The record queue on the app's database (cz.vednemesicnik.publikace#111), under the same Drive account as every other
 * action. `createPublikace` starts it and `close()` stops it.
 */
export function createRecordQueue(
  dependencies: SetupDependencies,
  articleSetup: ArticleSetup = createArticleSetup(dependencies),
): RecordQueue {
  let drive = driveTokenOf(dependencies)
  let editor = dependencies.driveAccountEmail ?? driveAccountEmail(dependencies.environment)
  return {
    articles: articleSetup.articles,
    artworks: createArtworkStore(dependencies.database),
    issues: articleSetup.issues,
    marks: createRecordStore(dependencies.database),
    now,
    origin: appOrigin(dependencies.environment),
    registryId:
      dependencies.registrySpreadsheetId ?? registrySpreadsheetId(dependencies.environment),
    reportError: dependencies.reportError ?? ignoreErrors,
    sheets: (accessToken) => createRecordSheets({ accessToken, editor, fetch: drive.fetch }),
    token: drive.token,
  }
}

/**
 * Builds the app on one database. `createPublikace` hands it the file on the volume; a test hands it
 * `:memory:` and a membership check of its own.
 */
export function createAppRouter(dependencies: AppDependencies) {
  let sessionCookie = createSessionCookie(dependencies.environment)
  let signedInUntil = createSignedInUntilCookie(dependencies.environment)
  let directory = createAccessDirectory(dependencies.database)
  let reportError = dependencies.reportError ?? ignoreErrors
  let driveAccountStore = createDriveAccountStore(
    dependencies.database,
    dependencies.driveTokenKey ?? driveTokenKey(dependencies.environment),
    reportError,
  )
  let fetch = dependencies.fetch ?? globalThis.fetch
  let credentials =
    dependencies.googleCredentials === undefined
      ? googleCredentials(dependencies.environment)
      : dependencies.googleCredentials
  let issueStore = createIssueStore(dependencies.database)
  /* Read once, so the dialog and Nastavení follow the same Registr (`11d`, `14j`). */
  let registryId =
    dependencies.registrySpreadsheetId ?? registrySpreadsheetId(dependencies.environment)
  let drive = driveTokenOf(dependencies)
  let articleSetup = createArticleSetup(dependencies)
  let artworksSetup = createArtworksSetup(dependencies, articleSetup)
  let issueSetup: IssueFixSetup = {
    articles: articleSetup.articles,
    files: (accessToken) => createIssueFiles({ accessToken, fetch: drive.fetch }),
    folders: (accessToken) => recordedFolders(dependencies, accessToken, drive.fetch),
    groups: artworksSetup.groups,
    issuesFolderId: dependencies.issuesFolderId ?? issuesFolderId(dependencies.environment),
    now,
    store: issueStore,
    token: drive.token,
  }
  let checkMembership = createRecordingCheck(dependencies)
  let jobRuns = createJobRunStore(dependencies.database)
  let suggestions = createSuggestionStore(dependencies.database)
  let printHandoffs = createPrintHandoffStore(dependencies.database)
  let articleComments = createArticleCommentsStore(dependencies.database)
  let proofreaders = createProofreadersStore(dependencies.database)

  let router = createRouter({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the browser
     *     saw, a static file and a refusal included; a shared link's key and a Google callback's
     *     code stay out of the line,
     *   - `compression()` above the files, because the stylesheet and the fonts are the
     *     largest things the app sends; Brotli at quality 4, as the host compresses the web,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - the fast exits next — `serveFavicons()`, `serveManual()` and `serveAssets()` — so no
     *     file request ever reaches the session store and the manual sets no cookie;
     *     `serveAssets()` also leaves the assets in the context,
     *   - `asyncContext()` above `render()`, so every page drawn, an error page included, reaches
     *     its stylesheet and script entry, and before `csrf()`, so `<CsrfField />` can reach the
     *     token while the page is drawn,
     *   - `render()` above everything a controller uses, so every one has `context.render`, and
     *     `provideRunningVersion()` beside it, for the version line in the panel's foot,
     *   - `formData()` before `csrf()`, which reads the token from the submitted body; a body
     *     that will not parse reads as an empty form, which `csrf()` then refuses, rather than
     *     a 500 reported for every bot that sends one; never on the API's paths (decoded, as the
     *     router matches them), which read their own body under a far smaller cap,
     *   - `session()` before `csrf()`, whose token lives in it, and before `loadAuth()`, which
     *     reads the person out of it,
     *   - `loadAccess()` before `loadAuth()`, whose ten-minute check asks the access list, and
     *     `loadDriveAccount()` beside it, for the banner every editor screen draws, and
     *     `loadIssues()`, `loadArticles()`, `loadRoster()` and `loadSuggestions()` beside that,
     *   - `loadAuth()` before `csrf()`, so a refused form can tell an expired sign-in apart, and
     *     `loadReviewCount()`, `loadProofreadingCount()` and `loadSuggestionCount()` after it, for
     *     the numbers beside _Ke kontrole_, _Korektura_ and _Redakce_ in the panel, and
     *     `loadFailingJobs()` beside that, for the banner of a job that fails or went quiet,
     *   - `takeToasts()` last, so the message is cleared while the session can still be saved.
     *
     * The session, the sign-in, CSRF and the toasts are skipped for a shared link's page and for
     * the API, neither of which sets a cookie (`public-link.server.ts`); `publicLinkHeaders()`
     * marks a shared link's answers `noindex`, and sits right under the logger so that it marks
     * every one of them.
     */
    middleware: [
      logRequests(),
      publicLinkHeaders(),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      serveFavicons(),
      serveManual(STATIC_DIR),
      serveAssets(dependencies.assets),
      asyncContext(),
      render(dependencies.assets),
      provideRunningVersion(runningVersion(dependencies.environment, 'publikace')),
      outsideSegments(firstSegments(routes.api), formData({ suppressErrors: true })),
      skipWithoutSession(session(sessionCookie, createSqliteSessionStorage(dependencies.database))),
      loadAccess({
        checkMembership,
        directory,
        domain: dependencies.domain ?? authorizedDomain(dependencies.environment),
        proofreadersAddress: async () => (await proofreaders.find())?.email ?? null,
      }),
      loadDriveAccount({
        expectedEmail: (
          dependencies.driveAccountEmail ?? driveAccountEmail(dependencies.environment)
        ).toLowerCase(),
        store: driveAccountStore,
      }),
      loadIssues({ hasRegistry: registryId !== '', setup: issueSetup, store: issueStore }),
      loadArticles({
        articles: articleSetup.articles,
        artworks: artworksSetup,
        links: articleSetup.links,
        origin: articleSetup.origin,
        printHandoffs,
        proofreaders,
        runs: jobRuns,
        setup: articleSetup,
      }),
      loadActivityOverview(createActivityOverviewStore(dependencies.database)),
      loadRoster(createRosterStore(dependencies.database)),
      loadRosterRoles(createRosterRoleStore(dependencies.database)),
      loadSuggestions(suggestions),
      skipWithoutSession(
        loadAuth({
          origin: articleSetup.origin,
          rechecks: dependencies.accessRechecks ?? createAccessRechecks({ reportError }),
        }),
      ),
      skipWithoutSession(loadReviewCount(artworksSetup.artworks, articleSetup.articles)),
      skipWithoutSession(loadProofreadingCount(articleSetup.articles)),
      skipWithoutSession(loadSuggestionCount(suggestions)),
      skipWithoutSession(loadFailingJobs(jobRuns, now)),
      skipWithoutSession(
        csrf({
          // Behind a TLS-terminating proxy the request's own URL says `http:`.
          origin: articleSetup.origin,
          /* A form sent after the session expired has lost its token with it. Somebody no longer
           signed in is sent to sign in again (`10a`, `expired`) rather than shown a bare 403. */
          onError: (_reason, context) =>
            context.get(Auth)?.ok === true
              ? new Response('Forbidden', { status: 403 })
              : signInRedirect(context as RequestContext, signedInUntil),
        }),
      ),
      skipWithoutSession(takeToasts()),
    ],
  })

  router.map(routes, createHomeController(signedInUntil))
  router.map(routes.issues, createIssuesController(signedInUntil))
  router.map(routes.proofreading, createProofreadingController(signedInUntil))
  router.map(routes.newsroom, createNewsroomController(signedInUntil))
  router.map(routes.newsroom.activity, createActivityOverviewController(signedInUntil))
  router.map(routes.newsroom.roles, createRolesController(signedInUntil))
  router.map(routes.links, createLinksController())
  router.map(routes.links.artworks, createArtworksController())
  router.map(
    routes.links.activity,
    createActivityController({
      domain: dependencies.domain ?? authorizedDomain(dependencies.environment),
      now,
      origin: articleSetup.origin,
      rounds: createActivityRoundStore(dependencies.database),
      secret: activityLinkSecret(dependencies.environment),
    }),
  )
  router.map(
    routes.api.artworkReplies,
    createArtworkRepliesController({
      artworks: artworksSetup.artworks,
      jobAccount: (
        dependencies.jobAccount ?? scriptJobAccount(dependencies.environment)
      ).toLowerCase(),
      now,
      runs: jobRuns,
      verifyIdentityToken:
        dependencies.verifyJobToken ??
        createIdentityTokenVerifier({
          audiences: scriptTokenAudiences(dependencies.environment),
          fetch,
        }),
    }),
  )
  router.map(
    routes.api.approvals,
    createApprovalsController({
      articles: articleSetup.articles,
      jobAccount: (
        dependencies.jobAccount ?? scriptJobAccount(dependencies.environment)
      ).toLowerCase(),
      now,
      runs: jobRuns,
      verifyIdentityToken:
        dependencies.verifyJobToken ??
        createIdentityTokenVerifier({
          audiences: scriptTokenAudiences(dependencies.environment),
          fetch,
        }),
    }),
  )
  router.map(
    routes.api.printHandoff,
    createPrintHandoffController({
      handoffs: printHandoffs,
      jobAccount: (
        dependencies.jobAccount ?? scriptJobAccount(dependencies.environment)
      ).toLowerCase(),
      now,
      runs: jobRuns,
      verifyIdentityToken:
        dependencies.verifyJobToken ??
        createIdentityTokenVerifier({
          audiences: scriptTokenAudiences(dependencies.environment),
          fetch,
        }),
    }),
  )
  router.map(
    routes.api.articleComments,
    createArticleCommentsController({
      digests: articleComments,
      jobAccount: (
        dependencies.jobAccount ?? scriptJobAccount(dependencies.environment)
      ).toLowerCase(),
      now,
      runs: jobRuns,
      verifyIdentityToken:
        dependencies.verifyJobToken ??
        createIdentityTokenVerifier({
          audiences: scriptTokenAudiences(dependencies.environment),
          fetch,
        }),
    }),
  )
  let portalAnswers = dependencies.portalAnswers ?? createPortalAnswers(dependencies)
  let portalDomain = dependencies.domain ?? authorizedDomain(dependencies.environment)
  router.map(
    routes.api.portal,
    createPortalWaitingController({
      articles: articleSetup.articles,
      artworks: artworksSetup.artworks,
      callers: portalCallers(dependencies.environment),
      isEditor: createEditorStanding({ answers: portalAnswers, directory, domain: portalDomain }),
      isProofreader: createProofreaderStanding({
        answers: portalAnswers,
        domain: portalDomain,
        proofreadersAddress: async () => (await proofreaders.find())?.email ?? null,
      }),
      issues: issueStore,
      now,
      origin: articleSetup.origin,
    }),
  )
  router.map(
    routes.api.web,
    createWebController({
      callers: webCallers(dependencies.environment),
      now,
      roster: createRosterStore(dependencies.database),
    }),
  )
  router.map(
    routes.api.zadosti,
    createZadostiController({
      callers: zadostiCallers(dependencies.environment),
      enrolments: createEnrolmentStore(dependencies.database),
      now,
    }),
  )
  router.map(
    routes.review,
    createReviewController(signedInUntil, {
      answers: createAnswerStore(dependencies.database),
      articles: articleSetup.articles,
      artworks: artworksSetup.artworks,
      mailer: articleSetup.mailer,
      mailLog: articleSetup.mailLog,
      mailPerDay: articleSetup.mailPerDay,
      runs: jobRuns,
    }),
  )
  let chooseAccount = createChooseAccountCookie(dependencies.environment)
  router.map(routes.auth, createAuthController(signedInUntil, chooseAccount))
  router.map(
    routes.auth.google,
    createGoogleController(signedInUntil, {
      chooseAccount,
      credentials,
      origin: articleSetup.origin,
    }),
  )
  router.map(
    routes.settings,
    createSettingsController(signedInUntil, {
      driveFiles: {
        issuesFolderId: dependencies.issuesFolderId ?? issuesFolderId(dependencies.environment),
        registrySpreadsheetId: registryId,
        templateId: articleSetup.templateId,
      },
      proofreaders,
      runs: jobRuns,
    }),
  )
  router.map(
    routes.settings.account,
    createDriveAccountController(signedInUntil, { credentials, origin: articleSetup.origin }),
  )
  router.map(
    routes.settings.jobs,
    createJobsController(signedInUntil, {
      jobRunner: dependencies.jobRunner ?? createAppJobRunner(articleSetup, dependencies),
      proofreaders,
      runs: jobRuns,
      starter:
        dependencies.jobStarter ?? createJobStarter(jobStartEndpoints(dependencies.environment)),
    }),
  )

  return router
}

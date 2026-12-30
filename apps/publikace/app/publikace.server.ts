import { type Assets, createAssets } from './assets.ts'
import { createAccessRechecks } from './auth/access-rechecks.server.ts'
import { createPortalAnswers } from './auth/membership.server.ts'
import {
  activityLinkSecret,
  appOrigin,
  articleTemplateDocumentId,
  authorizedDomain,
  driveAccountEmail,
  driveTokenKey,
  type Environment,
  googleCredentials,
  groupMembershipEndpoint,
  initialAdminEmail,
  isProduction,
  issuesFolderId,
  mailSendEndpoint,
  portalCallers,
  publicMailPerDay,
  replyCheckEndpoint,
  sessionSecrets,
  webCallers,
  zadostiCallers,
} from './auth/environment.server.ts'
import { createAccessDirectory } from './data/access.server.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { normalizeEmail } from './domain/access.ts'
import { DEFAULT_PUBLIC_MAIL_PER_DAY } from './domain/artwork.ts'
import { now } from './domain/time.ts'
import { cleanUpAbandoned } from './drive/article-setup.server.ts'
import { cleanUpAbandonedArtworks } from './drive/artworks-setup.server.ts'
import { cleanUpAbandonedGroups, groupSetupOf } from './drive/group-setup.server.ts'
import { startRecordQueue } from './drive/record-queue.server.ts'
import { errorWay } from './error-way.ts'
import { createAppJobRunner } from './jobs/app-job-runner.server.ts'
import { startDismissalSweep } from './jobs/dismissal-sweep.server.ts'
import { startSessionSweep } from './jobs/session-sweep.server.ts'
import { settleBeforeClosing } from '@vednemesicnik/server-kit/closing.server.ts'
import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import { startPeriodicJob } from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import {
  createAppRouter,
  createArticleSetup,
  createArtworksSetup,
  createDefaultDriveToken,
  createRecordQueue,
} from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Publikace = {
  /**
   * Stops the record queue and the background jobs, waiting for a pass and a run under way and, a
   * few seconds at most, for a re-check of access in the background and the questions about groups
   * Portál asked for, then closes the asset server and the database. A second call does nothing.
   */
  close(): Promise<void>
  /** Answers one request; an error the router let through is a logged 500. */
  fetch(request: Request): Promise<Response>
}

/**
 * Every read that refuses a production deployment, before anything is opened: a deployment that
 * could let nobody in, or create no issue, fails here rather than at somebody's first click, and a
 * host that started it keeps nothing of it.
 */
function checkConfiguration(environment: Environment): void {
  authorizedDomain(environment)
  appOrigin(environment)
  googleCredentials(environment)
  issuesFolderId(environment)
  sessionSecrets(environment)
  driveTokenKey(environment)
  driveAccountEmail(environment)
  articleTemplateDocumentId(environment)
  mailSendEndpoint(environment)
  groupMembershipEndpoint(environment)
  publicMailPerDay(environment, DEFAULT_PUBLIC_MAIL_PER_DAY)
  portalCallers(environment)
  webCallers(environment)
  zadostiCallers(environment)
  activityLinkSecret(environment)
}

/** Production starts without it, so that only the jobs that read replies fail (`replyCheckEndpoint`). */
function warnOfMissingReplyCheck(environment: Environment): void {
  let endpoint = replyCheckEndpoint(environment)
  if (isProduction(environment) && 'missing' in endpoint) {
    console.warn(`[mail] no reply will be read: ${endpoint.missing.join(', ')} not configured`)
  }
}

/**
 * Starts the app on the variables it is handed and resolves once it can answer.
 *
 * It owns no process: it listens on nothing, installs no signal handler and never exits. A
 * misconfiguration rejects with its Czech message and leaves nothing open, so a host serving other
 * sites beside it can answer this one's hostname with an error and keep serving the rest.
 * `server.ts` is the host for working on this repository alone.
 *
 * @param host.reportError The host's error tracking: a 500, a cleanup or a record that keeps
 *   failing, a misconfiguration. Without it they are only logged.
 */
export async function createPublikace(
  environment: Environment,
  host: { reportError?: ReportError } = {},
): Promise<Publikace> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  warnOfMissingReplyCheck(environment)

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)

    /* The first administrator, only while the access list has no named account (`03`, row 26). */
    let initialAdmin = normalizeEmail(initialAdminEmail(environment))
    let directory = createAccessDirectory(database.database)
    if (initialAdmin !== '') {
      await directory.seedInitialAdmin(initialAdmin, now())
    } else if (isProduction(environment) && (await directory.listAccounts()).length === 0) {
      throw new Error('Přístup nemá žádný jmenovaný účet a chybí INITIAL_ADMIN_EMAIL.')
    }

    /*
     * Before the first request, no request is running, so every article attempt, artwork group
     * attempt and artwork batch left uncommitted is one a crash or a failed cleanup left behind:
     * its files go to the bin now (`11c`), and so does every upload that waited 24 hours unsent
     * (`21d`). A Drive that does not answer delays it to the next send and does not stop the app.
     */
    let base = { database: database.database, environment, reportError }
    /* One Drive access token for the process: the cleanup, the router and the record queue. */
    let setup = { ...base, driveToken: createDefaultDriveToken(base) }
    try {
      let articleSetup = createArticleSetup(setup)
      await cleanUpAbandoned(articleSetup)
      let artworksSetup = createArtworksSetup(setup, articleSetup)
      await cleanUpAbandonedGroups(groupSetupOf(articleSetup, artworksSetup))
      await cleanUpAbandonedArtworks(artworksSetup)
    } catch (error) {
      console.error('[drive] the cleanup at startup did not run:', error)
      reportError(error, 'drive')
    }

    assets = await createAssets(environment)
    let accessRechecks = createAccessRechecks({ reportError })
    let portalAnswers = createPortalAnswers(base)
    let jobRunner = createAppJobRunner(createArticleSetup(setup), setup)
    let router = createAppRouter({ ...setup, accessRechecks, assets, jobRunner, portalAnswers })

    /*
     * The Registr and each Evidence follow the database from here on (cz.vednemesicnik.publikace#111), a pass every 30 s
     * that keeps nothing alive and holds no request: a sheet that does not answer only delays them.
     */
    let recordQueue = startRecordQueue(createRecordQueue(setup))
    let dismissalSweep = startDismissalSweep(base)
    let sessionSweep = startSessionSweep(base)

    /* Looks at the clock every minute, which starts the jobs whose time has come (`APP_JOBS`). */
    let jobTicking = startPeriodicJob(jobRunner.runDue, {
      failure: 'The background jobs were not looked at',
      intervalMs: 60_000,
      reportError,
    })

    let openAssets = assets
    let closing: Promise<void> | null = null

    return {
      close() {
        closing ??= Promise.all([
          recordQueue.stop(),
          dismissalSweep.stop(),
          sessionSweep.stop(),
          jobTicking.stop(),
          jobRunner.stop(),
          settleBeforeClosing([accessRechecks.idle(), portalAnswers.idle()]),
        ]).then(async () => {
          await Promise.allSettled([openAssets.close(), database.close()])
        })
        return closing
      },
      fetch: answerWithErrorPages({
        answer: (request) => router.fetch(request),
        appName: 'Publikace',
        assets,
        reportError,
        wayOn: errorWay,
      }),
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}

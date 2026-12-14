import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { createMailer, mailerUnavailable } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { startPeriodicJob } from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import {
  type AskRequestStatus,
  createRequestStatus,
  requestStatusUnavailable,
} from './accounts/request-status.server.ts'
import { type Assets, createAssets } from './assets.ts'
import { type Calendar, calendarUnavailable } from './calendar/calendar.server.ts'
import { createFreeBusy } from './calendar/free-busy.server.ts'
import { createMeetingQueue } from './calendar/meeting-queue.server.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { createInvitableGroupStore } from './data/invitable-groups.server.ts'
import { createJobRunStore } from './data/job-runs.server.ts'
import { createUserStore } from './data/users.server.ts'
import { type Directory, directoryUnavailable } from './directory/directory.server.ts'
import { now } from './domain/time.ts'
import {
  appOrigin,
  checkConfiguration,
  type Environment,
  groupMembershipEndpoint,
  initialAdminEmail,
  isProduction,
  mailSendEndpoint,
  uctyOrigin,
  uctyStatusSecret,
} from './environment.server.ts'
import { createJobRunner } from './jobs/job-runner.server.ts'
import { createJobWork, type JobWork } from './jobs/job-work.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import { createNoticeLine } from './mail/notice-line.server.ts'
import type { SendNotice } from './mail/send-notice.server.ts'
import { createAppRouter } from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Schuzky = {
  /**
   * Waits for the background jobs that run, then closes the asset server and the database. A
   * second call does nothing.
   */
  close(): Promise<void>
  /** Answers one request; an error the router let through is a logged 500. */
  fetch(request: Request): Promise<Response>
  /**
   * Drops what the app remembers of the members' calendars, so a change of the fake calendar shows
   * at the next page; a host never needs it.
   */
  forgetFreeBusy(): void
  /**
   * Runs a background job once as its schedule would, for the fake app and the suite; with
   * `workAt`, as if it were that moment.
   */
  runJob(job: JobKey, workAt?: Temporal.Instant): Promise<void>
}

/** How often the app looks whether a background job's time has come. */
const JOBS_TICK_MS = 60_000

/**
 * Starts the app on the variables it is handed and resolves once it can answer.
 *
 * It owns no process: it listens on nothing, installs no signal handler and never exits. A
 * misconfiguration rejects with its Czech message and leaves nothing open, so a host serving other
 * sites beside it can answer this one's hostname with an error and keep serving the rest.
 * `server.ts` is the host for working on Schůzky alone.
 *
 * @param host.askRequestStatus Účty for the suite and the fake app; a host never passes it, and the
 *   app asks Účty itself (`UCTY_ORIGIN`) or, without `UCTY_STATUS_SECRET`, never asks.
 * @param host.calendar The association's calendar for the suite and the fake app; a host never
 *   passes it, and until the app writes the real one (#1300) every confirmation fails as
 *   unavailable.
 * @param host.checkMembership The membership service for the suite and the fake app; a host never
 *   passes it, and the app calls `SCRIPT__Auth__Group_Membership` (`GAS_GROUP_MEMBERSHIP_URL`) or,
 *   outside production without it, a service that never knows.
 * @param host.directory The directory for the suite and the fake app; a host never passes it, and
 *   until the app reads the real one (#1300) the invitee search answers that it is unavailable.
 * @param host.failsJob Which background jobs fail instead of doing their work, for the suite and the
 *   fake app; a host never passes it.
 * @param host.fakeGoogle Google's answers for the suite and the fake app; a host never passes it.
 * @param host.invitableGroups The groups a meeting may invite, put on the allow-list at start for the
 *   suite and the fake app until Settings lists them (#1300); a host never passes them.
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 * @param host.sendNotice The mail line for the suite and the fake app; a host never passes it, and
 *   the app sends through `schuzky@`'s mail service (`GAS_MAIL_SEND_URL`) or, outside production
 *   without it, not at all: every e-mail is then recorded as failed.
 */
export async function createSchuzky(
  environment: Environment,
  host: {
    askRequestStatus?: AskRequestStatus
    calendar?: Calendar
    checkMembership?: MembershipCheck
    directory?: Directory
    failsJob?: (job: JobKey) => boolean
    fakeGoogle?: FakeGoogle
    invitableGroups?: readonly string[]
    reportError?: ReportError
    sendNotice?: SendNotice
  } = {},
): Promise<Schuzky> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }
  if (host.askRequestStatus !== undefined && isProduction(environment)) {
    throw new Error('Falešné Účty nikdy neběží jako produkce.')
  }
  if (host.calendar !== undefined && isProduction(environment)) {
    throw new Error('Falešný kalendář nikdy neběží jako produkce.')
  }
  if (host.checkMembership !== undefined && isProduction(environment)) {
    throw new Error('Falešná služba členství nikdy neběží jako produkce.')
  }
  if (host.directory !== undefined && isProduction(environment)) {
    throw new Error('Falešný adresář nikdy neběží jako produkce.')
  }
  if (host.failsJob !== undefined && isProduction(environment)) {
    throw new Error('Úloha, která selže schválně, nikdy neběží jako produkce.')
  }
  if (host.invitableGroups !== undefined && isProduction(environment)) {
    throw new Error('Skupiny k pozvání vybírají správci v Nastavení, ne hostitel.')
  }
  if (host.sendNotice !== undefined && isProduction(environment)) {
    throw new Error('Falešná pošta nikdy neběží jako produkce.')
  }

  let database: OpenDatabase = openDatabase(databasePath(environment))
  let assets: Assets | null = null

  try {
    /*
     * Before the first request, so no request meets an old schema. One process on one machine is
     * the whole deployment, which is what makes migrating at startup safe.
     */
    await migrateDatabase(database.database)
    await seedAdministrator(database, environment)
    let invitable = createInvitableGroupStore(database.database)
    for (let group of host.invitableGroups ?? []) await invitable.add(group, null, now())

    let endpoint = groupMembershipEndpoint(environment)
    let checkMembership =
      host.checkMembership ??
      (endpoint === null ? membershipUnavailable : createMembershipCheck(endpoint, { reportError }))

    let calendar = host.calendar ?? calendarUnavailable
    let freeBusy = createFreeBusy({ calendar, now, reportError })

    let secret = uctyStatusSecret(environment)
    let askRequestStatus =
      host.askRequestStatus ??
      (secret === null
        ? requestStatusUnavailable
        : createRequestStatus({ now, origin: uctyOrigin(environment), reportError, secret }))

    let mailbox = mailSendEndpoint(environment)
    let sendNotice =
      host.sendNotice ??
      createNoticeLine(mailbox === null ? mailerUnavailable : createMailer(mailbox))
    let meetingQueue = createMeetingQueue()
    let jobRuns = createJobRunStore(database.database)
    let jobRunner = createJobRunner({
      jobs: JOBS,
      now,
      reportError,
      runs: jobRuns,
      work: failingWork(
        createJobWork({
          calendar,
          database: database.database,
          meetingQueue,
          origin: appOrigin(environment),
          reportError,
          sendNotice,
        }),
        host.failsJob,
      ),
    })

    assets = await createAssets(environment)
    let router = createAppRouter({
      askRequestStatus,
      assets,
      calendar,
      checkMembership,
      database: database.database,
      directory: host.directory ?? directoryUnavailable,
      environment,
      fakeGoogle: host.fakeGoogle,
      freeBusy,
      jobRunner,
      jobRuns,
      meetingQueue,
      reportError,
      sendNotice,
    })

    let ticking = startPeriodicJob(jobRunner.runDue, {
      failure: 'The background jobs were not looked at',
      intervalMs: JOBS_TICK_MS,
      reportError,
    })

    let openAssets = assets
    let closing: Promise<void> | null = null

    /* The jobs first: one that runs still writes into the database. */
    async function close(): Promise<void> {
      await Promise.allSettled([ticking.stop(), jobRunner.stop()])
      await Promise.allSettled([openAssets.close(), database.close()])
    }

    return {
      close() {
        closing ??= close()
        return closing
      },
      async fetch(request) {
        try {
          return await router.fetch(request)
        } catch (error) {
          // A request the browser gave up on rejects with its own abort reason, which is noise.
          if (!(request.signal.aborted && error === request.signal.reason)) {
            console.error(error)
            reportError(error, 'request')
          }
          return new Response('Internal Server Error', { status: 500 })
        }
      },
      forgetFreeBusy: freeBusy.forget,
      runJob: jobRunner.runScheduled,
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}

/** The jobs' work with the jobs `fails` names throwing in its place. */
function failingWork(work: JobWork, fails: ((job: JobKey) => boolean) | undefined): JobWork {
  if (fails === undefined) return work
  let entries = JOBS.map(({ key }) => [
    key,
    async (at: Temporal.Instant) => {
      if (fails(key)) throw new Error('The job failed on purpose')
      return work[key](at)
    },
  ])
  return Object.fromEntries(entries) as JobWork
}

/**
 * The first administrator, from `INITIAL_ADMIN_EMAIL` while the app has none. In production an app
 * with neither refuses to start: nobody could ever open Settings to name one.
 */
async function seedAdministrator(database: OpenDatabase, environment: Environment): Promise<void> {
  let users = createUserStore(database.database)
  let email = initialAdminEmail(environment)
  if (email !== '') {
    await users.seedInitialAdmin(email, now())
    return
  }
  if (isProduction(environment) && (await users.listAdministrators()).length === 0) {
    throw new Error('Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL.')
  }
}

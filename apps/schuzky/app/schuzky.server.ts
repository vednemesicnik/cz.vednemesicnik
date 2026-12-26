import { createAccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import { settleBeforeClosing } from '@vednemesicnik/server-kit/closing.server.ts'
import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { createMailer, mailerUnavailable } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { createJobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { startPeriodicJob } from '@vednemesicnik/server-kit/jobs/periodic.server.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import {
  createMembershipCheck,
  type MembershipCheck,
  membershipUnavailable,
  rememberGroupNames,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import {
  type AskRequestStatus,
  createRequestStatus,
  requestStatusUnavailable,
} from './accounts/request-status.server.ts'
import { createGoogleConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import type { FakeConsent } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { APP_ACCOUNT_SCOPES } from './domain/app-account.ts'
import { routes } from './routes.ts'
import { type Assets, createAssets } from './assets.ts'
import type { Calendar } from './calendar/calendar.server.ts'
import { createFreeBusy } from './calendar/free-busy.server.ts'
import { createGoogleCalendar } from './calendar/google-calendar.server.ts'
import { createGoogleCalendars } from './calendar/google-calendars.server.ts'
import { createMeetingQueue } from './calendar/meeting-queue.server.ts'
import type { ListCalendars } from './calendar/shared-calendars.server.ts'
import {
  type AssociationCalendar,
  type AssociationCalendarStore,
  createAssociationCalendarStore,
} from './data/association-calendar.server.ts'
import { ACCOUNT_AREA, createAppAccountStore } from './data/app-account.server.ts'
import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from './data/database.server.ts'
import { createInvitableGroupStore } from './data/invitable-groups.server.ts'
import { createJobRunStore } from './data/job-runs.server.ts'
import { createOrganiserGroupStore } from './data/organiser-groups.server.ts'
import { createUserStore } from './data/users.server.ts'
import type { Directory } from './directory/directory.server.ts'
import { createGoogleDirectory } from './directory/google-directory.server.ts'
import { now } from './domain/time.ts'
import {
  appAccountEmail,
  appOrigin,
  authorizedDomain,
  checkConfiguration,
  type Environment,
  googleCredentials,
  groupMembershipEndpoint,
  initialDomainAdminEmail,
  isProduction,
  mailSendEndpoint,
  tokenKey,
  zadostiOrigin,
  zadostiStatusSecret,
} from './environment.server.ts'
import { createJobWork, type JobWork } from './jobs/job-work.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import { createNoticeLine } from './mail/notice-line.server.ts'
import type { SendNotice } from './mail/send-notice.server.ts'
import { errorWay } from './error-way.ts'
import { createAppRouter } from './router.ts'

/** The running app: what answers its requests and what stops it. */
export type Schuzky = {
  /**
   * Waits for the background jobs that run and, a few seconds at most, for the questions under way
   * about groups, then closes the asset server and the database. A second call does nothing.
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
   * Has the app ask Google for an access token of its account, as a call to Google's APIs would, so
   * an account Google stopped accepting shows as _Odpojeno_; for the fake app and the suite.
   */
  refreshAccount(): Promise<void>
  /**
   * Runs a background job once as its schedule would, for the fake app and the suite; with
   * `workAt`, as if it were that moment.
   */
  runJob(job: JobKey, workAt?: Temporal.Instant): Promise<void>
}

/** How often the app looks whether a background job's time has come. */
const JOBS_TICK_MS = 60_000

/** How long Google may take to hand out an access token; a page waits for it. */
const TOKEN_TIMEOUT_MS = 10_000

/**
 * Starts the app on the variables it is handed and resolves once it can answer.
 *
 * It owns no process: it listens on nothing, installs no signal handler and never exits. A
 * misconfiguration rejects with its Czech message and leaves nothing open, so a host serving other
 * sites beside it can answer this one's hostname with an error and keep serving the rest.
 * `server.ts` is the host for working on Schůzky alone.
 *
 * @param host.askRequestStatus Žádosti for the suite and the fake app; a host never passes it, and the
 *   app asks Žádosti itself (`ZADOSTI_ORIGIN`) or, without `ZADOSTI_STATUS_SECRET`, never asks.
 * @param host.calendar The association's calendar and the members' for the suite and the fake app; a
 *   host never passes it, and the app reaches Google Calendar as its connected account.
 * @param host.checkMembership The membership service for the suite and the fake app; a host never
 *   passes it, and the app calls `SCRIPT__Auth__Group_Membership` (`GAS_GROUP_MEMBERSHIP_URL`) or,
 *   outside production without it, a service that never knows.
 * @param host.directory The directory for the suite and the fake app; a host never passes it, and
 *   the app reads the association's as its connected account.
 * @param host.failsJob Which background jobs fail instead of doing their work, for the suite and the
 *   fake app; a host never passes it.
 * @param host.fakeConsent Google's consent for the app's account and its token endpoint, for the suite
 *   and the fake app; a host never passes it.
 * @param host.fakeGoogle Google's answers for the suite and the fake app; a host never passes it.
 * @param host.invitableGroups The groups a meeting may invite, put on the allow-list at start for the
 *   suite and the fake app; a host never passes them, since administrators list them in Settings.
 * @param host.listCalendars The calendars shared with the app's account for the suite and the fake app;
 *   a host never passes them, and the app reads the account's list in Google Calendar.
 * @param host.reportError The host's error tracking, handed a 500 beside its log line. Without it
 *   the log line is all there is.
 * @param host.sendNotice The mail line for the suite and the fake app; a host never passes it, and
 *   the app sends through `schuzky@`'s mail service (`GAS_MAIL_SEND_URL`) or, outside production
 *   without it, not at all: every e-mail is then recorded as failed.
 * @param host.unpickedCalendar Where the suite and the fake app confirm a date before an administrator
 *   picks the calendar; a host never passes it, and until the pick no date can be confirmed.
 */
export async function createSchuzky(
  environment: Environment,
  host: {
    askRequestStatus?: AskRequestStatus
    calendar?: Calendar
    checkMembership?: MembershipCheck
    directory?: Directory
    failsJob?: (job: JobKey) => boolean
    fakeConsent?: FakeConsent
    fakeGoogle?: FakeGoogle
    invitableGroups?: readonly { email: string; name: string }[]
    listCalendars?: ListCalendars
    reportError?: ReportError
    sendNotice?: SendNotice
    unpickedCalendar?: () => AssociationCalendar | null
  } = {},
): Promise<Schuzky> {
  let reportError = host.reportError ?? ignoreErrors

  checkConfiguration(environment)
  if (host.fakeGoogle !== undefined && isProduction(environment)) {
    throw new Error('Falešné přihlášení Googlem nikdy neběží jako produkce.')
  }
  if (host.fakeConsent !== undefined && isProduction(environment)) {
    throw new Error('Falešný souhlas Googlu nikdy neběží jako produkce.')
  }
  if (host.askRequestStatus !== undefined && isProduction(environment)) {
    throw new Error('Falešné Žádosti nikdy neběží jako produkce.')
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
  if (host.listCalendars !== undefined && isProduction(environment)) {
    throw new Error('Falešný seznam kalendářů nikdy neběží jako produkce.')
  }
  if (host.sendNotice !== undefined && isProduction(environment)) {
    throw new Error('Falešná pošta nikdy neběží jako produkce.')
  }
  if (host.unpickedCalendar !== undefined && isProduction(environment)) {
    throw new Error('Kalendář spolku vybírá správce v Nastavení, ne hostitel.')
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
    for (let { email, name } of host.invitableGroups ?? []) {
      await invitable.seed(email, name, now())
    }

    let endpoint = groupMembershipEndpoint(environment)
    let organiserGroups = createOrganiserGroupStore(database.database)
    /* Wherever the service is asked, a listed group's name is kept current with its answer. */
    let checkMembership = rememberGroupNames(
      host.checkMembership ??
        (endpoint === null
          ? membershipUnavailable
          : createMembershipCheck(endpoint, { reportError })),
      (group, name) => organiserGroups.recordName(group, name),
      reportError,
    )
    let groupAnswers = createGroupAnswers(checkMembership, now)

    let account = {
      expectedEmail: appAccountEmail(environment),
      store: createAppAccountStore(database.database, { key: tokenKey(environment), reportError }),
    }
    let accountConsent =
      host.fakeConsent?.consent ??
      createGoogleConsent({
        callbackPath: routes.settings.account.callback.href(),
        credentials: googleCredentials(environment),
        domain: authorizedDomain(environment),
        expectedEmail: account.expectedEmail,
        origin: appOrigin(environment),
        scopes: APP_ACCOUNT_SCOPES,
      })
    let accountToken = createAccountToken({
      area: ACCOUNT_AREA,
      credentials: host.fakeConsent?.credentials ?? googleCredentials(environment),
      fetch: host.fakeConsent?.fetch,
      now,
      store: account.store,
      timeoutMs: TOKEN_TIMEOUT_MS,
    })
    let directory =
      host.directory ??
      createGoogleDirectory({
        account: accountToken,
        domain: authorizedDomain(environment),
        now,
        reportError,
      })

    let listCalendars =
      host.listCalendars ??
      createGoogleCalendars({
        account: accountToken,
        domain: authorizedDomain(environment),
        reportError,
      })

    let calendar =
      host.calendar ?? createGoogleCalendar({ account: accountToken, listCalendars, reportError })
    let associationCalendar = orUnpicked(
      createAssociationCalendarStore(database.database),
      host.unpickedCalendar,
    )
    let freeBusy = createFreeBusy({ calendar, now, reportError })

    let secret = zadostiStatusSecret(environment)
    let askRequestStatus =
      host.askRequestStatus ??
      (secret === null
        ? requestStatusUnavailable
        : createRequestStatus({ now, origin: zadostiOrigin(environment), reportError, secret }))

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
          associationCalendar,
          calendar,
          database: database.database,
          domain: authorizedDomain(environment),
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
      account,
      accountConsent,
      askRequestStatus,
      assets,
      calendar,
      checkMembership,
      confirmingCalendar: associationCalendar,
      database: database.database,
      directory,
      environment,
      fakeGoogle: host.fakeGoogle,
      freeBusy,
      groupAnswers,
      jobRunner,
      jobRuns,
      listCalendars,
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

    /* The jobs and the questions about groups first: either still writes into the database. */
    async function close(): Promise<void> {
      await Promise.allSettled([
        ticking.stop(),
        jobRunner.stop(),
        settleBeforeClosing([groupAnswers.idle()]),
      ])
      await Promise.allSettled([openAssets.close(), database.close()])
    }

    return {
      close() {
        closing ??= close()
        return closing
      },
      fetch: answerWithErrorPages({
        answer: (request) => router.fetch(request),
        appName: 'Schůzky',
        assets,
        reportError,
        wayOn: errorWay,
      }),
      forgetFreeBusy: freeBusy.forget,
      async refreshAccount() {
        await accountToken.token()
      },
      runJob: jobRunner.runScheduled,
    }
  } catch (error) {
    await Promise.allSettled([assets?.close(), database.close()])
    throw error
  }
}

/** The picked calendar as `store` has it, and before the pick the one the fakes confirm into. */
function orUnpicked(
  store: AssociationCalendarStore,
  unpicked: (() => AssociationCalendar | null) | undefined,
): AssociationCalendarStore {
  if (unpicked === undefined) return store
  return { ...store, find: async () => (await store.find()) ?? unpicked() }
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
  let email = initialDomainAdminEmail(environment)
  if (email !== '') {
    await users.seedInitialAdmin(email, now())
    return
  }
  if (isProduction(environment) && (await users.listAdministrators()).length === 0) {
    throw new Error('Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL.')
  }
}

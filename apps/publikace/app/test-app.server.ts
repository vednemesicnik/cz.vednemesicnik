import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createSession } from 'remix/session'

import { type Assets, createAssets } from './assets.ts'
import { type AccessRechecks, createAccessRechecks } from './auth/access-rechecks.server.ts'
import { createPortalAnswers } from './auth/membership.server.ts'
import { appOrigin, type Environment } from './auth/environment.server.ts'
import type {
  MembershipAnswer,
  MembershipCheck,
} from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import {
  createSessionCookie,
  EDITOR_SESSION_KEY,
  type StoredEditor,
} from './auth/session.server.ts'
import { type AccessDirectory, createAccessDirectory } from './data/access.server.ts'
import { createArticleStore } from './data/articles.server.ts'
import { type BatchRow, createArtworkStore, type HolderRef } from './data/artworks.server.ts'
import { createDriveAccountStore, type DriveAccountStore } from './data/drive-account.server.ts'
import { createIssueStore } from './data/issues.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { createLinkStore } from './data/links.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './data/database.server.ts'
import { createSqliteSessionStorage } from './data/session-storage.server.ts'
import { ARTWORKS_FOLDER_NAME, LICENCES_FOLDER_NAME } from './domain/article-folders.ts'
import type { AppJobKey } from './domain/jobs.ts'
import type { Link } from './domain/link.ts'
import { now } from './domain/time.ts'
import { createDriveTrust, type DriveTrust } from './drive/drive-trust.server.ts'
import { createFakeDrive, type FakeDrive } from './drive/fake-drive.server.ts'
import type { IdentityTokenVerifier, VerifiedIdentity } from './auth/identity-token.server.ts'
import { createAppJobRunner } from './jobs/app-job-runner.server.ts'
import type { JobStarter } from './jobs/job-starter.server.ts'
import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import type { RecordQueue } from './drive/record-queue.server.ts'
import { createFakeReplyCheck, type FakeReplyCheck } from './mail/fake-reply-check.server.ts'
import { answerWithErrorPages } from '@vednemesicnik/server-kit/error-pages.server.tsx'
import { ignoreErrors } from '@vednemesicnik/server-kit/report.ts'
import { errorWay } from './error-way.ts'
import {
  type AppDependencies,
  createAppRouter,
  createArticleSetup,
  createRecordQueue,
} from './router.ts'

const FAKE_IDENTITY_PREFIX = 'fake-identity.'

/** The token the fake verifier answers with Google's keys out of reach. */
export const UNREACHABLE_IDENTITY_TOKEN = 'fake-identity-unreachable'

/**
 * A token the suite's verifier vouches for, as Google's would be for the account a job runs as.
 * Any other string is refused.
 */
export function fakeIdentityToken(
  identity: Omit<VerifiedIdentity, 'hostedDomain'> & { hostedDomain?: string | null },
): string {
  let full: VerifiedIdentity = { hostedDomain: null, ...identity }
  return `${FAKE_IDENTITY_PREFIX}${Buffer.from(JSON.stringify(full)).toString('base64url')}`
}

const fakeIdentityVerifier: IdentityTokenVerifier = async (token) => {
  if (token === UNREACHABLE_IDENTITY_TOKEN) return { status: 'unavailable' }
  if (!token.startsWith(FAKE_IDENTITY_PREFIX)) return { status: 'refused' }
  let identity = JSON.parse(
    Buffer.from(token.slice(FAKE_IDENTITY_PREFIX.length), 'base64url').toString('utf8'),
  ) as VerifiedIdentity
  return { identity, status: 'verified' }
}

/**
 * The variables the suite runs on: none but `NODE_ENV`, so every reader gives its development
 * default, and `test`, which keeps the asset server from watching files.
 */
export const TEST_ENVIRONMENT: Environment = { NODE_ENV: 'test' }

let suiteAssets: Promise<Assets> | null = null

/*
 * One asset server for every app on `TEST_ENVIRONMENT` in the process, because building the script
 * entry for each test would slow the suite down; without a watcher it holds nothing open.
 */
function assetsFor(environment: Environment): { assets: Promise<Assets>; isShared: boolean } {
  if (environment !== TEST_ENVIRONMENT) {
    return { assets: createAssets(environment), isShared: false }
  }
  suiteAssets ??= createAssets(TEST_ENVIRONMENT)
  return { assets: suiteAssets, isShared: true }
}

/** The domain every test runs on, fictional like everything else in the suite. */
export const TEST_DOMAIN = 'vednemesicnik.test'

/** The app's account on Drive in the suite, on the same fictional domain. */
export const TEST_DRIVE_ACCOUNT = 'publikace.app@vednemesicnik.test'

/** The key the suite encrypts the Drive token with. */
export const TEST_DRIVE_TOKEN_KEY = Buffer.alloc(32, 3)

/** The folder on the fake shared drive that holds every issue. */
export const TEST_ISSUES_FOLDER = 'fake-issues-folder'

/** The article template on the fake shared drive. */
export const TEST_TEMPLATE = 'fake-article-template'

/**
 * The Registr on the fake drive, with the scripts' list Vydání and one issue made before the app
 * in it, so a test can see that list stay as it is.
 */
export const TEST_REGISTRY = 'fake-registry'
export const TEST_REGISTRY_OLD_ROWS = [
  [
    'Vydání',
    'ID složky',
    'ID tabulky',
    'Aktivní',
    'URL – Vytvořit článek',
    'Vytvořeno',
    'URL – Vytvořit skupinu obrazových děl',
  ],
  ['VDM_2026_4', 'fake-old-folder', 'fake-old-evidence', true, '', 46300, ''],
]

export type TestApp = {
  /** The asset server the pages link to. */
  assets: Assets
  /** A browser with its own cookies; it starts signed out. */
  browser(): TestBrowser
  close(): Promise<void>
  database: OpenDatabase['database']
  directory: AccessDirectory
  /** Google as the app sees it in the suite: the token endpoint and Drive's files. */
  drive: FakeDrive
  /**
   * While set, the Mailer keeps every message but answers that it was not sent: with the error
   * given, or with one that may pass on a later try.
   */
  failMail(failure: boolean | string): void
  /** Runs the app's own jobs; nothing in the suite looks at the clock for it. */
  jobRunner: JobRunner<AppJobKey>
  /** While `true`, every job's `doPost` refuses _Spustit teď_. */
  failJobStart(failure: boolean): void
  /** Every _Spustit teď_ the app sent a job's `doPost`, in order, taken or not. */
  jobStarts: { job: string; startKey: string }[]
  /** Called with each start the `doPost` took, as the job's one-off trigger would run it. */
  onJobStart(handler: ((start: { job: string; startKey: string }) => void) | null): void
  /** What the app answers, for a request that is not a browser's: `pnpm app:fake` serves it. */
  fetch(request: Request): Promise<Response>
  /** Every message the app handed the Mailer, in order, sent or not. */
  mail: MailMessage[]
  /** What came to the mailbox the consent requests go from, as the reply checker answers it. */
  mailbox: FakeReplyCheck
  /** The store of the app's account on Drive, on the same database. */
  driveAccount: DriveAccountStore
  /** The record queue on the same database and fake Drive, for a test to run a pass of. */
  record: RecordQueue
  /** Sets what the fake membership service answers for a group. */
  setMembership(
    group: string,
    answer: (email: string) => MembershipAnswer | Promise<MembershipAnswer>,
  ): void
  /** The answers about access asked in the background, for a test to wait for with `idle()`. */
  accessRechecks: AccessRechecks
}

export type TestBrowser = {
  cookie(name: string): string | undefined
  /** `GET`, following no redirect. */
  get(path: string, headers?: HeadersInit): Promise<Response>
  /**
   * `POST` of a form, with the CSRF token of the page the form is on (`from`). Fields as a
   * `URLSearchParams` keep a name given more than once, as the author cards send theirs.
   */
  post(
    path: string,
    fields: Record<string, string> | URLSearchParams,
    from?: string,
  ): Promise<Response>
  /** `POST` of a body as it is, repeated fields included, with no CSRF token: a public form. */
  send(path: string, body: URLSearchParams): Promise<Response>
  /** `POST` of raw bytes with the headers given, as the artworks page sends a file. */
  sendBytes(path: string, body: Uint8Array<ArrayBuffer>, headers: HeadersInit): Promise<Response>
  /** Keeps a cookie as a `Set-Cookie` value would give it. */
  setCookie(serialized: string): void
  /**
   * Signs in as somebody already allowed, the way the Google callback would leave it: an
   * editor-in-chief unless `roles` says otherwise, on an answer that came at `decidedAt` (now).
   */
  signInAs(
    email: string,
    displayName?: string,
    authorizedUntil?: number,
    roles?: { isEditor: boolean; isProofreader: boolean },
    decidedAt?: number,
  ): Promise<void>
}

/**
 * The fake Drive, where every change a test or `/_fake` makes behind the app's back first empties
 * the trust: the app would learn of it only once five minutes passed (#1122), and the next check
 * is meant to see it.
 */
export function forgettingDrive(drive: FakeDrive, trust: DriveTrust): FakeDrive {
  let forgetting =
    <Arguments extends unknown[]>(change: (...args: Arguments) => void) =>
    (...args: Arguments) => {
      trust.forget()
      change(...args)
    }
  return {
    ...drive,
    failCreate: forgetting(drive.failCreate),
    failRestore: forgetting(drive.failRestore),
    failRewriteOf: forgetting(drive.failRewriteOf),
    failStep: forgetting(drive.failStep),
    failTrashOf: forgetting(drive.failTrashOf),
    goDown: forgetting(drive.goDown),
    heal: forgetting(drive.heal),
    loseReplyOnCreate: forgetting(drive.loseReplyOnCreate),
    loseReplyOnStep: forgetting(drive.loseReplyOnStep),
    move: forgetting(drive.move),
    remove: forgetting(drive.remove),
    restore: forgetting(drive.restore),
    reviseDoc: forgetting(drive.reviseDoc),
    touch: forgetting(drive.touch),
    trash: forgetting(drive.trash),
  }
}

/**
 * The whole app on an empty `:memory:` database and a fake membership service, with a
 * browser that keeps cookies. Nothing leaves the process.
 *
 * The browser's requests come from `appOrigin()`, the origin CSRF checks them against, so the
 * same harness works on another port when the environment's `APP_ORIGIN` names it. `overrides`
 * swaps a dependency for one test, such as an empty `registrySpreadsheetId` for a deployment
 * without a Registr, or `googleCredentials: null` for one without a Google client.
 */
export async function createTestApp(
  overrides: Pick<
    Partial<AppDependencies>,
    'environment' | 'googleCredentials' | 'jobStarter' | 'registrySpreadsheetId'
  > = {},
): Promise<TestApp> {
  let environment = overrides.environment ?? TEST_ENVIRONMENT
  let origin = appOrigin(environment)
  let { assets, isShared } = assetsFor(environment)
  let opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)

  let answers = new Map<string, (email: string) => MembershipAnswer | Promise<MembershipAnswer>>()
  let checkMembership: MembershipCheck = async (email, group) =>
    answers.get(group)?.(email) ?? { status: 'unknown-group' }

  let driveTrust = createDriveTrust({ now })
  let accessRechecks = createAccessRechecks({ reportError: ignoreErrors })
  let drive = forgettingDrive(createFakeDrive(), driveTrust)
  drive.seedTemplate(TEST_TEMPLATE, 'TEMPLATE__Publication__Article')
  drive.seedSpreadsheet(TEST_REGISTRY, 'Registr', [
    { cells: TEST_REGISTRY_OLD_ROWS, title: 'Vydání' },
  ])
  let mail: MailMessage[] = []
  let mailbox = createFakeReplyCheck()
  let mailFailure: string | null = null
  let jobStarts: { job: string; startKey: string }[] = []
  let isJobStartFailing = false
  let jobStartHandler: ((start: { job: string; startKey: string }) => void) | null = null
  /* Every job's `doPost` is known, as in a deployment that set them all. */
  let jobStarter: JobStarter = {
    canStart: () => true,
    async start(job, startKey) {
      jobStarts.push({ job, startKey })
      if (isJobStartFailing) return { error: 'the fake doPost is failing', ok: false }
      jobStartHandler?.({ job, startKey })
      return { ok: true }
    },
  }
  let dependencies: AppDependencies = {
    accessRechecks,
    assets: await assets,
    checkMembership,
    database: opened.database,
    domain: TEST_DOMAIN,
    driveAccountEmail: TEST_DRIVE_ACCOUNT,
    driveTokenKey: TEST_DRIVE_TOKEN_KEY,
    driveTrust,
    environment,
    fetch: drive.fetch,
    googleCredentials: { clientId: 'test-client', clientSecret: 'test-secret' },
    issuesFolderId: TEST_ISSUES_FOLDER,
    mailer: async (message) => {
      mail.push(message)
      if (mailFailure === null) return { ok: true }
      return { error: mailFailure, ok: false }
    },
    jobAccount: TEST_DRIVE_ACCOUNT,
    jobStarter,
    registrySpreadsheetId: TEST_REGISTRY,
    replyCheck: mailbox,
    templateId: TEST_TEMPLATE,
    verifyJobToken: fakeIdentityVerifier,
    ...overrides,
  }
  let portalAnswers = createPortalAnswers(dependencies)
  let jobRunner = createAppJobRunner(createArticleSetup(dependencies), dependencies)
  let router = createAppRouter({ ...dependencies, jobRunner, portalAnswers })
  let answer = answerWithErrorPages({
    answer: (request) => router.fetch(request),
    appName: 'Publikace',
    assets: dependencies.assets,
    reportError: ignoreErrors,
    wayOn: errorWay,
  })
  let record = createRecordQueue(dependencies)
  let storage = createSqliteSessionStorage(opened.database)
  let sessionCookie = createSessionCookie(environment)

  function browser(): TestBrowser {
    let shared = createTestBrowser({ fetch: answer, origin })

    return {
      cookie: shared.cookie,
      get: shared.get,
      async post(path, fields, from = '/settings') {
        // A token given in the fields is sent as it is, without visiting the page first.
        let given = fields instanceof URLSearchParams ? fields.get('_csrf') : fields._csrf
        let token = given ?? (await shared.csrfToken(from))
        let body = new URLSearchParams(fields)
        body.set('_csrf', token)
        return shared.post(path, body, origin, { Referer: new URL(from, origin).href })
      },
      send: (path, body) =>
        shared.request(path, { body, headers: { Origin: origin }, method: 'POST' }),
      async sendBytes(path, body, headers) {
        let all = new Headers(headers)
        all.set('Origin', origin)
        if (!all.has('Content-Length')) all.set('Content-Length', String(body.byteLength))
        return shared.request(path, { body, headers: all, method: 'POST' })
      },
      setCookie(serialized) {
        shared.keepCookie(serialized)
      },
      async signInAs(
        email,
        displayName = email,
        authorizedUntil = Date.now() + 60_000,
        roles = { isEditor: true, isProofreader: false },
        decidedAt = Date.now(),
      ) {
        let session = createSession()
        session.set(EDITOR_SESSION_KEY, {
          authorizedUntil,
          decidedAt,
          displayName,
          email,
          ...roles,
        } satisfies StoredEditor)
        let id = await storage.save(session)
        if (id === null) throw new Error('The test session was not saved.')
        // The session middleware wraps the id with its expiry, and reads nothing else.
        let value = JSON.stringify({ expires: Date.now() + 60 * 60 * 1000, value: id })
        shared.keepCookie(await sessionCookie.serialize(value))
      },
    }
  }

  return {
    accessRechecks,
    assets: dependencies.assets,
    browser,
    async close() {
      await Promise.all([accessRechecks.idle(), jobRunner.stop(), portalAnswers.idle()])
      await Promise.allSettled([isShared ? null : dependencies.assets.close(), opened.close()])
    },
    database: opened.database,
    directory: createAccessDirectory(opened.database),
    drive,
    driveAccount: createDriveAccountStore(opened.database, TEST_DRIVE_TOKEN_KEY),
    record,
    failMail(failure) {
      mailFailure =
        failure === false ? null : failure === true ? 'the fake Mailer is failing' : failure
    },
    failJobStart(failure) {
      isJobStartFailing = failure
    },
    jobRunner,
    jobStarts,
    onJobStart(handler) {
      jobStartHandler = handler
    },
    fetch: answer,
    mail,
    mailbox,
    setMembership(group, answer) {
      answers.set(group, answer)
    },
  }
}

/** Connects the Drive account straight in the database, as a return from Google would. */
export async function connectDriveAccount(app: TestApp): Promise<void> {
  await app.driveAccount.connect({
    at: now(),
    by: 'marie@vednemesicnik.test',
    email: TEST_DRIVE_ACCOUNT,
    refreshToken: 'test-refresh-token',
  })
}

/** Adds an administrator straight to the list, as `INITIAL_ADMIN_EMAIL` does at startup. */
export async function seedAdmin(app: TestApp, email: string): Promise<void> {
  await app.directory.seedInitialAdmin(email, now())
}

/** When the seeds below happened. */
export const SEEDED_AT = Temporal.Instant.from('2026-11-18T09:00:00Z')

/** An issue with its three folders stored, completed or not. */
export async function seedIssue(
  app: TestApp,
  name = 'VDM_2026_6',
  options: { isComplete?: boolean } = {},
): Promise<string> {
  let issues = createIssueStore(app.database)
  let inserted = await issues.insert({
    at: SEEDED_AT,
    name,
    startedByEmail: 'marie@vednemesicnik.test',
    startedByName: 'Marie Horáková',
  })
  if (!inserted.ok) throw new Error('The issue was not seeded.')
  let id = inserted.issue.id
  await issues.setFolder(id, 'issue', `f-${name}`)
  await issues.setFolder(id, 'articles', `f-${name}-articles`)
  await issues.setFolder(id, 'print', `f-${name}-print`)
  if (options.isComplete !== false) await issues.complete(id, SEEDED_AT)
  return id
}

/**
 * A created article of the issue, with its folder and the two inside it on the fake drive and its
 * link for artworks, as the article page leaves it.
 */
export async function seedArticle(
  app: TestApp,
  issueId: string,
  name = 'Školní jídelna po roce',
  {
    at = SEEDED_AT,
    authors = [{ email: 'tereza.vlkova@external.test', name: 'Tereza Vlková' }],
  }: { at?: Temporal.Instant; authors?: { email: string; name: string }[] } = {},
): Promise<{
  articleId: string
  artworksFolderId: string
  docId: string
  folderId: string
  licencesFolderId: string
  link: Link
}> {
  let articles = createArticleStore(app.database)
  let links = createLinkStore(app.database)
  let articleLink = await links.articleLinkOf(issueId)
  if (articleLink === null) throw new Error('The issue has no link for articles.')
  let issue = await createIssueStore(app.database).findById(issueId)
  let { attempt } = started(
    await articles.startAttempt({
      at,
      authors,
      formKey: `seeded-${issueId}-${newKey()}`,
      issueId,
      linkId: articleLink.id,
      name,
    }),
  )
  let folderId = `f-article-${attempt.id}`
  app.drive.seedFolder(folderId, name, issue?.folderIds.articles ?? '')
  await articles.setDriveId(attempt.id, 'folder', folderId)
  let artworksFolderId = `f-artworks-${attempt.id}`
  let licencesFolderId = `f-licences-${attempt.id}`
  app.drive.seedFolder(artworksFolderId, ARTWORKS_FOLDER_NAME, folderId)
  app.drive.seedFolder(licencesFolderId, LICENCES_FOLDER_NAME, folderId)
  await articles.setDriveId(attempt.id, 'artworks-folder', artworksFolderId)
  await articles.setDriveId(attempt.id, 'licences-folder', licencesFolderId)
  let docId = `d-article-${attempt.id}`
  app.drive.seedDoc(docId, name, folderId)
  await articles.setDriveId(attempt.id, 'doc', docId)
  await articles.setDriveId(attempt.id, 'meta', `m-article-${attempt.id}`)
  await articles.commit(attempt.id, at)
  let link = (await links.artworksLinksOf(issueId)).get(attempt.id)
  if (link === undefined) throw new Error('The article has no link for artworks.')
  return { articleId: attempt.id, artworksFolderId, docId, folderId, licencesFolderId, link }
}

/** The job account's token, as `ScriptApp.getIdentityToken()` gives it to the reply check. */
export const JOB_TOKEN = fakeIdentityToken({ email: TEST_DRIVE_ACCOUNT, name: null })

/**
 * A committed batch of the article, or of the group, whose request the Mailer accepted, with as many artworks as
 * asked, as the artworks page leaves it.
 */
export async function seedBatch(
  app: TestApp,
  holder: HolderRef & { link: Link },
  issueId: string,
  options: {
    at?: Temporal.Instant
    count?: number
    isSent?: boolean
    provider?: { email: string; name: string }
    /** Whom each artwork is signed by, in their order. */
    signatures?: readonly string[]
  } = {},
): Promise<BatchRow> {
  let { link } = holder
  let holderRef: HolderRef =
    holder.articleId === null
      ? { articleId: null, groupId: holder.groupId }
      : { articleId: holder.articleId }
  let artworks = createArtworkStore(app.database)
  let at = options.at ?? SEEDED_AT
  let formKey = `seeded-batch-${newKey()}`
  let ids: string[] = []
  for (let index = 0; index < (options.count ?? 2); index += 1) {
    let upload = await artworks.addUpload({
      ...holderRef,
      at,
      driveFileId: `img-${formKey}-${index}`,
      formKey,
      isReadable: true,
      linkId: link.id,
      mimeType: 'image/jpeg',
      originalName: `ilustrace-${index + 1}.jpg`,
      size: 1000,
      storedName: `${String(index).padStart(64, 'a')}.jpg`,
      uploadKey: `upload-${formKey}-${index}`,
    })
    ids.push(upload.id)
    app.drive.seedImage(upload.driveFileId, upload.storedName, 'seeded-artworks')
  }
  let { batch } = await artworks.startBatch({
    ...holderRef,
    artworks: ids.map((id, index) => ({
      author: options.signatures?.[index] ?? '',
      id,
      source: '',
    })),
    at,
    formKey,
    issueId,
    linkId: link.id,
    provider: options.provider ?? { email: 'klara.simkova@external.test', name: 'Klára Šimková' },
  })
  await artworks.commitBatch(batch.id, at)
  if (options.isSent !== false) await artworks.markMail(batch.id, 'sent', at)
  let committed = await artworks.findBatch(batch.id)
  if (committed === null) throw new Error('The batch was not seeded.')
  return committed
}

/** An attempt a test starts in an issue it never removed. */
export function started<T>(result: T | 'issue-removed'): T {
  if (result === 'issue-removed') throw new Error('The issue was removed.')
  return result
}

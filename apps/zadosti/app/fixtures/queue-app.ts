import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import {
  createFakeMailer,
  type FakeMailer,
} from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createFakeMembership,
  type FakeMembershipMode,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import type { Database } from 'remix/data-table'

import type { FakeConsent } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { createFakeAccountConsent } from '../fake-account-consent.server.ts'
import {
  createFakeRegister,
  type FakeRegister,
  withFakeRegister,
} from '../google/fake-register.server.ts'
import { openDatabase } from '../data/database.server.ts'
import type { ScanFiles } from '../data/scan-files.server.ts'
import { kindGroups } from '../data/schema.generated.ts'
import type { Environment } from '../environment.server.ts'
import type { Roster } from '../roster/roster.server.ts'
import { routes } from '../routes.ts'
import { createZadosti, type Zadosti } from '../zadosti.server.ts'

/*
 * The app for the suites of a kind a group decides, on a database file a test can read, with the
 * kind's group set. Only tests import it.
 */

export const ORIGIN = 'http://127.0.0.1:44210'

/** The administrator, who is in no kind's group. */
export const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}

/** The only account the app accepts as its own. */
export const APP_ACCOUNT = 'zadosti.app@vednemesicnik.test'

export const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE.email,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  MEMBERSHIP_FOLDER_ID: 'fake-membership-folder',
  MEMBERSHIP_SPREADSHEET_ID: 'fake-membership-sheet',
  NODE_ENV: 'test',
}

export type QueueApp = {
  app: Zadosti
  /** Google's consent for the app's account. */
  consent: FakeConsent
  database: Database
  /** The database's file. */
  databasePath: string
  mailer: FakeMailer
  /** The members' sheet and the shared drive, once the account is connected. */
  register: FakeRegister
  /** A browser on an IP address of its own, signed in as nobody. */
  browser(): ReturnType<typeof createTestBrowser>
  signedIn(person: FakeAccount): Promise<ReturnType<typeof createTestBrowser>>
  stop(): Promise<void>
}

/** What a suite may start its queue's app with instead of the usual. */
export type QueueAppOptions = {
  environment?: Partial<Environment>
  hasGroup?: boolean
  membership?: FakeMembershipMode
  reportError?: ReportError
  roster?: Roster
  scanFiles?: ScanFiles
}

/** Starts the app with `group` set for `kind`, and `decider` in it. */
export async function startQueueApp(
  { decider, group, kind }: { decider: FakeAccount; group: string; kind: string },
  options: QueueAppOptions = {},
): Promise<QueueApp> {
  let directory = await mkdtemp(join(tmpdir(), `zadosti-${kind}-`))
  let databasePath = join(directory, 'zadosti.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership({
    [group]: { members: [decider.email], name: 'Skupina druhu' },
  })
  membership.setMode(options.membership ?? 'answers')
  let mailer = createFakeMailer()
  let consent = createFakeAccountConsent(APP_ACCOUNT)
  let register = createFakeRegister()
  let app = await createZadosti(
    { ...ENVIRONMENT, ...options.environment, DATABASE_PATH: databasePath },
    {
      fakeConsent: withFakeRegister(consent, register),
      fakeGoogle: google,
      mailer: mailer.send,
      membership: membership.check,
      reportError: options.reportError,
      roster: options.roster,
      scanFiles: options.scanFiles,
    },
  )
  let { close, database } = openDatabase(databasePath)
  if (options.hasGroup !== false) {
    await database.create(kindGroups, { group_email: group, id: newRowId(), kind })
  }
  /* An IP address each, so the limit of forms per address counts only its own test. */
  let nextAddress = 1

  function browser() {
    return createTestBrowser({
      fetch: (request) => app.fetch(request),
      headers: { 'X-Forwarded-For': `192.0.2.${nextAddress++}` },
      origin: ORIGIN,
      signIn: {
        google,
        page: routes.admin.signIn.href(),
        start: routes.admin.google.start.href(),
      },
    })
  }

  return {
    app,
    consent,
    database,
    databasePath,
    browser,
    mailer,
    register,
    async signedIn(person) {
      google.answerAs(person)
      let signing = browser()
      let response = await signing.signIn()
      assert.equal(response.status, 303)
      assert.doesNotMatch(response.headers.get('Location') ?? '', /error/)
      return signing
    },
    async stop() {
      await close()
      await app.close()
      await rm(directory, { force: true, recursive: true })
    },
  }
}

/** The code of the last e-mail to `to`. */
export function lastCodeTo(mailer: FakeMailer, to: string): string {
  let message = mailer.sent.findLast((each) => each.to === to && each.subject.startsWith('Kód '))
  return message?.subject.slice('Kód '.length) ?? ''
}

/** Whether the database's file or its log still holds `text`. */
export async function isInFiles({ databasePath }: QueueApp, text: string): Promise<boolean> {
  let directory = dirname(databasePath)
  for (let entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    if ((await readFile(join(directory, entry.name))).includes(text)) return true
  }
  return false
}

import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import {
  createFakeMailer,
  type FakeMailer,
} from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createFakeMembership,
  type FakeMembershipMode,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import type { Database } from 'remix/data-table'

import { openDatabase } from '../data/database.server.ts'
import { kindGroups } from '../data/schema.generated.ts'
import { DONATION_FORM_STAMP_PURPOSE } from '../domain/donation-form.ts'
import { type Environment, sessionSecrets } from '../environment.server.ts'
import { routes } from '../routes.ts'
import { createZadosti, type Zadosti } from '../zadosti.server.ts'

/*
 * The app for the donations' suites, on a database file a test can read, with the donations'
 * group set, and a donor's way through the form. Only tests import it.
 */

export const ORIGIN = 'http://127.0.0.1:44210'
export const DONATION_GROUP = 'dary-vyrizeni@vednemesicnik.test'

/** The administrator, who is not in the donations' group. */
export const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}
/** In the donations' group. */
export const TOMAS: FakeAccount = {
  email: 'tomas.dvorak@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Tomáš Dvořák',
}

export const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE.email,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  NODE_ENV: 'test',
}

/** A person's form; `year` is the last one offered. */
export const JANA = {
  account: ['1234567899/0800', 'SK75 0900 0000 0012 3456 7899'],
  birthDate: '14. 5. 1990',
  city: 'České Budějovice',
  donorType: 'person',
  email: 'jana.novotna@external.test',
  firstName: 'Jana',
  lastName: 'Novotná',
  message: 'Dar přišel ve dvou splátkách.',
  postalCode: '370 01',
  street: 'Květná 12',
  year: String(Temporal.Now.zonedDateTimeISO('Europe/Prague').year - 1),
}

/** What of `JANA` must be nowhere but in the app. */
export const JANA_DATA = /Novotn|jana\.novotna|Květn|370 ?01|Budějovic|1990|1234567899|splátk/

export type DonationsApp = {
  app: Zadosti
  database: Database
  /** The database's file. */
  databasePath: string
  mailer: FakeMailer
  donorBrowser(): ReturnType<typeof createTestBrowser>
  signedIn(person: FakeAccount): Promise<ReturnType<typeof createTestBrowser>>
  stop(): Promise<void>
}

export async function startDonations(
  options: {
    environment?: Partial<Environment>
    hasGroup?: boolean
    membership?: FakeMembershipMode
  } = {},
): Promise<DonationsApp> {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-donations-'))
  let databasePath = join(directory, 'zadosti.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership({
    [DONATION_GROUP]: { members: [TOMAS.email], name: 'Vyřizování darů' },
  })
  membership.setMode(options.membership ?? 'answers')
  let mailer = createFakeMailer()
  let app = await createZadosti(
    { ...ENVIRONMENT, ...options.environment, DATABASE_PATH: databasePath },
    { fakeGoogle: google, mailer: mailer.send, membership: membership.check },
  )
  let { close, database } = openDatabase(databasePath)
  if (options.hasGroup !== false) {
    await database.create(kindGroups, {
      group_email: DONATION_GROUP,
      id: newRowId(),
      kind: 'donation',
    })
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
    database,
    databasePath,
    donorBrowser: browser,
    mailer,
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

/** The donor's form as a browser sends it, drawn an hour ago, so nobody takes it for a bot's. */
export function donationForm(fields: Record<string, string | readonly string[]> = {}) {
  return {
    ...JANA,
    [STAMP_FIELD]: signFormStamp(
      DONATION_FORM_STAMP_PURPOSE,
      sessionSecrets(ENVIRONMENT),
      Temporal.Now.instant().subtract({ hours: 1 }),
    ),
    ...fields,
  }
}

/** The code of the last e-mail to `to`. */
export function lastCodeTo(mailer: FakeMailer, to: string): string {
  let message = mailer.sent.findLast((each) => each.to === to && each.subject.startsWith('Kód '))
  return message?.subject.slice('Kód '.length) ?? ''
}

/** Asks for a confirmation and proves the address, to the page after the code. */
export async function askForConfirmation(
  { donorBrowser, mailer }: DonationsApp,
  fields: Record<string, string | readonly string[]> = {},
): Promise<string> {
  let browser = donorBrowser()
  let form = donationForm(fields)
  let sent = await browser.post(routes.form.donation.create.href(), form)
  assert.equal(sent.status, 303, await sent.clone().text())
  let email = String('email' in fields ? fields['email'] : JANA.email)
  let verified = await browser.post(routes.form.donation.verify.href(), {
    code: lastCodeTo(mailer, email),
  })
  assert.equal(verified.status, 303)
  assert.equal(verified.headers.get('Location'), routes.form.donation.sent.href())
  return (await browser.get(routes.form.donation.sent.href())).text()
}

/** Whether the database's file or its log still holds `text`. */
export async function isInFiles({ databasePath }: DonationsApp, text: string): Promise<boolean> {
  let directory = dirname(databasePath)
  for (let name of await readdir(directory)) {
    if ((await readFile(join(directory, name))).includes(text)) return true
  }
  return false
}

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { DONATION_FORM_STAMP_PURPOSE } from '../domain/donation-form.ts'
import { sessionSecrets } from '../environment.server.ts'
import { routes } from '../routes.ts'
import {
  ENVIRONMENT,
  lastCodeTo,
  type QueueApp,
  type QueueAppOptions,
  startQueueApp,
} from './queue-app.ts'

/*
 * The app for the donations' suites, with the donations' group set, and a donor's way through the
 * form. Only tests import it.
 */

export { ENVIRONMENT, isInFiles, lastCodeTo, MARIE, ORIGIN } from './queue-app.ts'

export const DONATION_GROUP = 'dary-vyrizeni@vednemesicnik.test'

/** In the donations' group. */
export const TOMAS: FakeAccount = {
  email: 'tomas.dvorak@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Tomáš Dvořák',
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

export type DonationsApp = QueueApp

export function startDonations(options: QueueAppOptions = {}): Promise<DonationsApp> {
  return startQueueApp({ decider: TOMAS, group: DONATION_GROUP, kind: 'donation' }, options)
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

/** Asks for a confirmation and proves the address, to the page after the code. */
export async function askForConfirmation(
  { browser: newBrowser, mailer }: DonationsApp,
  fields: Record<string, string | readonly string[]> = {},
): Promise<string> {
  let browser = newBrowser()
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

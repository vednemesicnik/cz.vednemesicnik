import {
  fakeAddress,
  refuseProduction,
  serveFake,
} from '@vednemesicnik/server-kit/standalone/fake-server.server.ts'

import { startRecordQueue } from '../app/drive/record-queue.server.ts'
import { createFakeApp } from '../app/fake-app.server.ts'

/*
 * `pnpm app:fake`: the app on the fake Drive, the fake Mailer and an in-memory database, with its
 * controls at `/_fake` (`app/fake-app.server.ts`). Started without `--env-file`, so `.env` is
 * never read, and every call to Google is answered by the fake. The origin is the app's one
 * variable, so that CSRF and every address the pages print name this server.
 */
refuseProduction(process.env)

const address = fakeAddress(process.env, 44110)
const fakeApp = await createFakeApp({ APP_ORIGIN: address.origin, NODE_ENV: process.env.NODE_ENV })
/* The record follows the fake database as it follows the real one, into the fake Registr. */
const recordQueue = startRecordQueue(fakeApp.app.record)

let mailPrinted = 0
function printMail() {
  for (let message of fakeApp.app.mail.slice(mailPrinted)) {
    console.log(`[mail] to ${message.to}: ${message.subject}`)
  }
  mailPrinted = fakeApp.app.mail.length
}

await serveFake(
  {
    /* The record's pass under way ends before the app closes. */
    close: () => recordQueue.stop().then(() => fakeApp.close()),
    fetch: (request) => fakeApp.fetch(request),
  },
  address,
  printMail,
)

let addresses = await fakeApp.addresses()
console.log(`  controls:      ${addresses.controls}`)
console.log(`  article page:  ${addresses.article}`)
console.log(`  artworks page: ${addresses.artworks}`)

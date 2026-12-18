import {
  fakeAddress,
  refuseProduction,
  serveFake,
} from '@vednemesicnik/server-kit/standalone/fake-server.server.ts'

import { createFakeApp } from '../app/fake-app.server.ts'

/*
 * `pnpm app:fake`: the app on a database in memory, with its controls at `/_fake`
 * (`app/fake-app.server.ts`). Started without `--env-file`, so `.env` is never read. The origin
 * is the variable the fake sets, so that every address the pages print names this server.
 */
refuseProduction(process.env)

const address = fakeAddress(process.env, 44410)
/* `SOURCE_URL_PUBLIKACE` alone may come from the shell, so Portál asks a running Publikace's fake
   (`pnpm publikace:app:fake`) instead of its own fake source. */
const publikace = process.env.SOURCE_URL_PUBLIKACE
const fakeApp = await createFakeApp({
  APP_ORIGIN: address.origin,
  NODE_ENV: process.env.NODE_ENV,
  ...(publikace ? { SOURCE_URL_PUBLIKACE: publikace } : {}),
})
await serveFake(fakeApp, address)

let addresses = fakeApp.addresses()
console.log(`  controls: ${addresses.controls}`)
console.log(`  app:      ${addresses.app}`)

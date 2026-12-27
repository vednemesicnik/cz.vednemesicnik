import {
  fakeAddress,
  refuseProduction,
  serveFake,
} from '@vednemesicnik/server-kit/standalone/fake-server.server.ts'

import { createFakeApp } from '../app/fake-app.server.ts'
import { FAKE_CATALOGUE } from '../app/fake-sources.server.ts'

/*
 * `pnpm app:fake`: the app on a database in memory, with its controls at `/_fake`
 * (`app/fake-app.server.ts`). Started without `--env-file`, so `.env` is never read. The origin
 * is the variable the fake sets, so that every address the pages print names this server.
 */
refuseProduction(process.env)

const address = fakeAddress(process.env, 44410)
/* A source's `SOURCE_URL_<NAME>` alone may come from the shell, so Portál asks a running app's
   fake instead of its own fake source: `SOURCE_URL_PUBLIKACE=http://127.0.0.1:44110` for
   `pnpm publikace:app:fake`, `SOURCE_URL_ZADOSTI=http://127.0.0.1:44210` for `pnpm zadosti:app:fake`,
   `SOURCE_URL_SCHUZKY=http://127.0.0.1:44310` for `pnpm schuzky:app:fake`,
   `SOURCE_URL_UKOLY=http://127.0.0.1:44510` for `pnpm ukoly:app:fake`. */
const elsewhere = Object.fromEntries(
  FAKE_CATALOGUE.flatMap(({ name }) => {
    let variable = `SOURCE_URL_${name.toUpperCase()}`
    let url = process.env[variable]
    return url ? [[variable, url]] : []
  }),
)
const fakeApp = await createFakeApp({
  APP_ORIGIN: address.origin,
  NODE_ENV: process.env.NODE_ENV,
  ...elsewhere,
})
await serveFake(fakeApp, address)

let addresses = fakeApp.addresses()
console.log(`  controls: ${addresses.controls}`)
console.log(`  app:      ${addresses.app}`)

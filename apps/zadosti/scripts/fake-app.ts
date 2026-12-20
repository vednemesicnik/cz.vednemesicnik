import {
  fakeAddress,
  refuseProduction,
  serveFake,
} from '@vednemesicnik/server-kit/standalone/fake-server.server.ts'

import { createFakeApp } from '../app/fake-app.server.ts'

/*
 * `pnpm app:fake`: the app on a database in memory, with its controls at `/_fake`
 * (`app/fake-app.server.ts`). Started without `--env-file`, so `.env` is never read. The origin
 * is the app's one variable, so that every address the pages print names this server.
 */
refuseProduction(process.env)

const address = fakeAddress(process.env, 44210)
const fakeApp = await createFakeApp({ APP_ORIGIN: address.origin, NODE_ENV: process.env.NODE_ENV })
await serveFake(fakeApp, address)

let addresses = fakeApp.addresses()
console.log(`  controls: ${addresses.controls}`)
console.log(`  admin:    ${addresses.admin}`)
console.log(`  app:      ${addresses.app}`)

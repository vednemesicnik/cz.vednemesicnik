import { serve } from 'remix/node-fetch-server'

import { isProduction } from '../app/environment.server.ts'
import { createFakeApp } from '../app/fake-app.server.ts'

/*
 * `pnpm app:fake`: the app on a database in memory, with its controls at `/_fake`
 * (`app/fake-app.server.ts`). Started without `--env-file`, so `.env` is never read.
 *
 * It listens on 127.0.0.1 alone, because the controls sign anybody in. The origin is the app's
 * one variable, so that every address the pages print names this server, and the port differs
 * from `app:dev`'s so both can run at once.
 */

/* An unset `NODE_ENV` is production too, so the guard asks the app's own rule. */
if (isProduction({ NODE_ENV: process.env.NODE_ENV })) {
  console.error('pnpm app:fake never runs as production: set NODE_ENV=development.')
  process.exit(1)
}

const host = '127.0.0.1'
const port = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 44210
const fakeApp = await createFakeApp({
  APP_ORIGIN: `http://${host}:${port}`,
  NODE_ENV: process.env.NODE_ENV,
})

const server = await serve({
  async fetch(request) {
    try {
      return await fakeApp.fetch(request)
    } catch (error) {
      if (!(request.signal.aborted && error === request.signal.reason)) console.error(error)
      return new Response('Internal Server Error', { status: 500 })
    }
  },
  hostname: host,
  port,
})

let addresses = fakeApp.addresses()
console.log(`Fake app on http://${host}:${port}`)
console.log(`  controls: ${addresses.controls}`)
console.log(`  admin:    ${addresses.admin}`)
console.log(`  app:      ${addresses.app}`)

/* Every connection closes at once, and the app closes once, whichever signal comes. */
let stopping: Promise<void> | undefined

function shutdown() {
  stopping ??= server
    .stop(true)
    .catch(console.error)
    .then(() => fakeApp.close())
    .finally(() => process.exit(0))
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

import * as http from 'node:http'
import { createRequestListener } from 'remix/node-fetch-server'

import { defaultDatabase, prepareDefaultDatabase } from './app/middleware/database.server.ts'
import { defaultRepository } from './app/middleware/repository.server.ts'
import { defaultSignatureStore } from './app/middleware/signatures.server.ts'
import { router } from './app/router.ts'
import { startAccountingExporter } from './app/accounting.server.ts'
import { startBackupScheduler } from './app/backups.server.ts'
import { startBounceSweeper } from './app/bounces.server.ts'
import { defaultAccountingExport } from './app/middleware/accounting.server.ts'
import { defaultDatabaseBackup } from './app/middleware/backups.server.ts'
import { defaultMailBounces } from './app/middleware/bounces.server.ts'
import { startRecurrenceScheduler } from './app/scheduler.server.ts'

const port = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 44600

/*
 * Set by `hmr.ts` for the process it supervises, and the address a person there actually
 * uses: this server listens on a port behind the proxy that holds it.
 */
const hmrProxyPort = process.env.HMR_PROXY_PORT
  ? Number.parseInt(process.env.HMR_PROXY_PORT, 10)
  : null

const server = http.createServer(
  createRequestListener(async (request) => {
    try {
      return await router.fetch(request)
    } catch (error) {
      if (!(request.signal.aborted && error === request.signal.reason)) {
        console.error(error)
      }
      return new Response('Internal Server Error', { status: 500 })
    }
  }),
)

/*
 * Before the port opens and before any schedule starts: a request would otherwise read tables that
 * are not there yet. A migration that fails ends the process with its message.
 */
await prepareDefaultDatabase()

server.listen(port, () => {
  /*
   * Under HMR the parent waits for this before it tells the browser the server changed, so
   * a page never reloads itself against a port that is not answering yet.
   */
  if (process.env.REMIX_NODE_HMR) {
    import('remix/node-hmr/runtime').then((nodeHmr) => nodeHmr.emitServerReady())
  }

  console.log(`Server listening on http://localhost:${hmrProxyPort ?? port}`)
})

/*
 * Started after `listen` so a slow first tick cannot delay the port opening, and against
 * the same store the request path uses — a scheduler writing into its own database would
 * issue invoices nobody could see.
 */
const stopScheduler = startRecurrenceScheduler({
  repository: defaultRepository(),
  signatures: defaultSignatureStore(),
})

/*
 * The other half of delivery: nothing tells this app an e-mail failed, so the mailbox
 * that sent it is swept for failures and they are matched back onto invoices. Same
 * store as everything else, for the same reason the schedule uses it.
 */
const stopSweeper = startBounceSweeper({
  bounces: defaultMailBounces(),
  repository: defaultRepository(),
})

/*
 * The way back. Everything above writes into one SQLite file, and the spreadsheet's free
 * version history is what holding the data here gave up — so a snapshot goes to Drive,
 * into a folder nothing else in this app can reach or delete from.
 *
 * The connection rather than the repository: the snapshot is of the whole database.
 */
const stopBackups = startBackupScheduler({
  backup: defaultDatabaseBackup(),
  database: defaultDatabase(),
})

/*
 * The one thing here that is written for somebody outside the app. It is a projection of
 * the year, rewritten only when the rows would differ — so an hour where nothing happened
 * costs one question and no write.
 */
const stopExporter = startAccountingExporter({
  exporter: defaultAccountingExport(),
  repository: defaultRepository(),
})

let shuttingDown = false

function shutdown() {
  if (shuttingDown) {
    return
  }

  shuttingDown = true
  stopScheduler()
  stopSweeper()
  stopBackups()
  stopExporter()
  server.close(() => process.exit(0))
  server.closeAllConnections()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

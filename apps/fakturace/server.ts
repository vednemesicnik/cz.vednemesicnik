import { serveForDevelopment } from '@vednemesicnik/server-kit/standalone/development-server.server.ts'

import { createFakturace } from './app/fakturace.server.ts'

/*
 * The app on its own, for working on this repository: `pnpm app:dev`, `pnpm app:start` and
 * `pnpm app:hmr`. A host that serves it beside other sites calls `createFakturace` itself, with
 * variables of its own. A rejection ends the process with its message, before the port opens.
 */
await serveForDevelopment(await createFakturace(process.env), process.env, 44600)

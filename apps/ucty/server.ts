import { serveForDevelopment } from '@vednemesicnik/server-kit/standalone/development-server.server.ts'

import { createUcty } from './app/ucty.server.ts'

/*
 * The app on its own, for working on this repository: `pnpm app:dev` and `pnpm app:start`. A host
 * that serves it beside other sites calls `createUcty` itself, with variables of its own.
 * A rejection ends the process with its message, before the port opens.
 */
await serveForDevelopment(await createUcty(process.env), process.env, 44200)

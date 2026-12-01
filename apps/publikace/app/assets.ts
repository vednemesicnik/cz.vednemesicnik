import { fileURLToPath } from 'node:url'
import { type Assets, createAppAssets } from '@vednemesicnik/server-kit/assets.server.ts'

import type { Environment } from './auth/environment.server.ts'

export { type Assets, requestAssets } from '@vednemesicnik/server-kit/assets.server.ts'

/*
 * The app's folder, whichever directory the process was started in: a host that runs the app
 * beside its own serves these files from here, not from its working directory.
 */
const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url))

/**
 * Publikace's asset server (`@vednemesicnik/server-kit/assets.server.ts`): its `app/`, its
 * browser floor and its runtime entry. Called once per running app.
 */
export function createAssets(environment: Environment): Promise<Assets> {
  return createAppAssets({
    environment,
    rootDir: ROOT_DIR,
    scriptEntry: 'app/actions/public/entry.ts',
  })
}

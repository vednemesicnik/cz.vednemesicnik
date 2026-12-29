import { fileURLToPath } from 'node:url'
import { type Assets, createAppAssets } from '@vednemesicnik/server-kit/assets.server.ts'

import type { Environment } from './environment.server.ts'

export { type Assets, requestAssets } from '@vednemesicnik/server-kit/assets.server.ts'

/*
 * The app's folder, whichever directory the process was started in: a host that runs the app
 * beside its own serves these files from here, not from its working directory.
 */
const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url))

/**
 * Fakturace's asset server (`@vednemesicnik/server-kit/assets.server.ts`): its `app/` and its
 * browser floor. Called once per running app.
 *
 * The script entry is the app's own and not the shared one, because it guards a form with unsaved
 * changes, drops a repeated submission and draws the wait, which the shared entry knows nothing of.
 */
export async function createAssets(environment: Environment): Promise<Assets> {
  let assets = await createAppAssets({ environment, rootDir: ROOT_DIR })
  try {
    let scriptEntry = await assets.server.getScriptEntry('app/actions/public/entry.ts')
    return { ...assets, scriptEntry }
  } catch (error) {
    await assets.close()
    throw error
  }
}

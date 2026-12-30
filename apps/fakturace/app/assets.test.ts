import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { existsSync } from 'node:fs'
import { describe, it } from 'remix/test'

import { testAssets } from './test-middleware.server.ts'

/**
 * The boundary, asserted rather than described.
 *
 * A refused file and a missing file are the same answer here — `fetch` returns `null` for
 * both, and `routes.ts` turns that into the 404 the browser sees. So every path below is
 * checked to exist on disk first: without that, deleting or renaming one of these modules
 * would leave the test passing for the wrong reason, which is the failure mode a boundary
 * test has.
 */

const SERVED = 'app/ui/public/internal-note-island.tsx'

const REFUSED = [
  /* Outside every `public/` directory: allowed by nothing. */
  'app/domain/dates.ts',
  'app/ui/invoice-actions.ts',
  /* Inside one, and denied for being a test — which is what lets it sit there at all. */
  'app/domain/public/money.test.ts',
  /* Installed and mapped, and in no allowed package: `remix` is not all of `node_modules/`. */
  'node_modules/qrcode/lib/index.js',
]

function ask(path: string): Promise<Response | null> {
  return testAssets.server.fetch(new Request(`http://localhost/assets/${path}`))
}

describe('the asset server', () => {
  it('serves a module from a public/ directory', async () => {
    let response = await ask(SERVED)

    assert.equal(response?.status, 200)
  })

  it('refuses every module that is not browser-reachable', async () => {
    let answers = await Promise.all(
      REFUSED.map(async (path) => {
        assert.ok(existsSync(path), `${path} no longer exists — the refusal proves nothing`)
        return [path, await ask(path)] as const
      }),
    )

    assert.deepEqual(
      answers.filter(([, response]) => response !== null).map(([path]) => path),
      [],
    )
  })
})

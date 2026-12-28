import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'

import { browserComponents, islands } from './island-modules.server.ts'

/**
 * One rule about the islands, enforced on the modules themselves.
 *
 * `remix/component-hmr` rewrites every browser component module so that a hot update can be applied
 * without a reload, and part of that rewrite is a guard: it walks the previous module
 * instance's exports, skips the ones it matched as components, and compares the rest **by
 * identity** against the new instance (`src/lib/module-boundary.ts` in
 * `@remix-run/component-hmr`). A `function` declaration is a fresh object on
 * every evaluation, so a single value export beside the component fails that comparison on
 * *every* edit, whatever changed, and the update is refused with
 * `Updated component module changed non-component export "…"`.
 *
 * What makes that worth a test is where the cost lands. Nothing fails and no screen breaks:
 * it is one line in a development log, during an edit, on a machine where somebody is busy
 * reading something else.
 *
 * ## Why the export's name is checked as well
 *
 * The same check matches components on PascalCase, so `export const island =
 * clientEntry(…)` is not a component as far as the transform is concerned. It carries one
 * export, satisfies the rule above, and is identity-compared anyway.
 *
 * ## How an island is found
 *
 * By its `$entry` stamp, in `island-modules.server.ts`. Importing is what makes the check
 * possible at all: `Object.keys` is exactly the value exports, and a type an island exports
 * beside its component is invisible here.
 */

const APP_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

/** What `isComponentExport` asks of a name before it will treat the export as a component. */
const PASCAL_CASE = /^[A-Z]/

describe('an island', () => {
  it('exports its component and nothing else', async () => {
    let offenders: string[] = []

    for (let { entry, names, path } of await islands(APP_DIRECTORY)) {
      for (let name of names) {
        if (name !== entry) {
          offenders.push(`${path.slice(APP_DIRECTORY.length)}: unexpected export "${name}"`)
        }
      }
    }

    assert.deepEqual(offenders, [])
  })

  it('gives that export a name a hot update reads as a component', async () => {
    let offenders: string[] = []

    for (let { entry, path } of await islands(APP_DIRECTORY)) {
      if (!PASCAL_CASE.test(entry)) {
        offenders.push(`${path.slice(APP_DIRECTORY.length)}: export "${entry}"`)
      }
    }

    assert.deepEqual(offenders, [])
  })

  /*
   * Both checks above pass just as well on an empty list, so the walk has to be seen finding
   * something. Two floors, because they fail for different reasons: the first says where the
   * browser's components live, the second says what marks one as hydrated.
   */
  it('is still being found by this test', async () => {
    assert.ok(
      browserComponents(APP_DIRECTORY).length > 0,
      'expected components under a public/ directory, found none — has the layout moved?',
    )
    assert.ok(
      (await islands(APP_DIRECTORY)).length > 0,
      'expected islands among them, found none — is clientEntry still stamping $entry?',
    )
  })
})

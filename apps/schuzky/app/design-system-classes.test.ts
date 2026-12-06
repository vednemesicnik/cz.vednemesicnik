import { fileURLToPath } from 'node:url'
import { compareHandWrittenClasses } from '@vednemesicnik/ui/hand-written-classes.ts'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

/*
 * The design system's classes Schůzky's sources write by hand, by file and by block or element:
 * none. A screen draws the design system through `packages/ui`, and a part the package lacks is
 * added there in the change that needs it (Component API, § A design-system component is drawn
 * through the package's component). No change adds to this list.
 */
const HAND_WRITTEN: Record<string, Record<string, number>> = {}

describe('the design system’s classes', () => {
  let comparison = compareHandWrittenClasses(
    fileURLToPath(new URL('.', import.meta.url)),
    HAND_WRITTEN,
  )

  it('are written by hand nowhere', async () => {
    let { added } = await comparison
    assert.deepEqual(added, [], `Draw these through packages/ui: ${added.join('; ')}`)
  })
})

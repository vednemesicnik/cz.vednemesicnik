import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { CreateApp } from '../../../server/start-app.ts'
import { createPortal } from './portal.server.ts'

/*
 * The host loads this module at run time and never typechecks it, so the shape it expects is
 * held here: `pnpm typecheck` fails when `createPortal` stops fitting it.
 */
describe('the host contract', () => {
  it('exports createPortal in the shape the host loads', () => {
    let loaded: CreateApp = createPortal
    assert.equal(typeof loaded, 'function')
  })
})

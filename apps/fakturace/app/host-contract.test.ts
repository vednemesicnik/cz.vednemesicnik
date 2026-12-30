import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { CreateApp } from '../../../server/start-app.ts'
import { createFakturace } from './fakturace.server.ts'

/*
 * The host loads this module at run time and never typechecks it, so the shape it expects is
 * held here: `pnpm typecheck` fails when `createFakturace` stops fitting it.
 */
describe('the host contract', () => {
  it('exports createFakturace in the shape the host loads', () => {
    let loaded: CreateApp = createFakturace
    assert.equal(typeof loaded, 'function')
  })
})

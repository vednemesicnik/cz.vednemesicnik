import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { CreateApp } from '../../../server/start-app.ts'
import { createZadosti } from './zadosti.server.ts'

/*
 * The host loads this module at run time and never typechecks it, so the shape it expects is
 * held here: `pnpm typecheck` fails when `createZadosti` stops fitting it.
 */
describe('the host contract', () => {
  it('exports createZadosti in the shape the host loads', () => {
    let loaded: CreateApp = createZadosti
    assert.equal(typeof loaded, 'function')
  })
})

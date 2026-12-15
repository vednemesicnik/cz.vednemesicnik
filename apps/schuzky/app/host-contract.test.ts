import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { CreateApp } from '../../../server/start-app.ts'
import { createSchuzky } from './schuzky.server.ts'

/*
 * The host loads this module at run time and never typechecks it, so the shape it expects is
 * held here: `pnpm typecheck` fails when `createSchuzky` stops fitting it.
 */
describe('the host contract', () => {
  it('exports createSchuzky in the shape the host loads', () => {
    let loaded: CreateApp = createSchuzky
    assert.equal(typeof loaded, 'function')
  })
})

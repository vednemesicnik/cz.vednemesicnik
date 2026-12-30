import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createTestApp, seedAdmin, SEEDED_AT } from '../test-app.server.ts'
import { createProofreadersStore } from './proofreaders.server.ts'
import { settingsChanges } from './schema.generated.ts'

const MARIE = 'marie@vednemesicnik.test'
const JAKUB = 'jakub@vednemesicnik.test'
const PROOFREADERS = 'korektori@vednemesicnik.test'

describe('the proofreaders’ address', () => {
  it('stays when whoever changes it lost the permission while the change waited', async () => {
    let app = await createTestApp()
    try {
      await seedAdmin(app, MARIE)
      await app.people.recordSignIn(JAKUB, 'Jakub Novák', SEEDED_AT)
      await app.directory.addAccount(MARIE, JAKUB, SEEDED_AT)
      let jakub = await app.directory.findAccount(JAKUB)
      if (jakub === null) throw new Error('The account was not added.')
      await app.directory.setAdmin(MARIE, jakub.id, true, SEEDED_AT)
      let proofreaders = createProofreadersStore(app.database)
      assert.equal(await proofreaders.save(PROOFREADERS, MARIE, SEEDED_AT), 'saved')

      let [, saved] = await Promise.all([
        app.directory.setAdmin(MARIE, jakub.id, false, SEEDED_AT),
        proofreaders.save('jina@vednemesicnik.test', JAKUB, SEEDED_AT),
      ])

      assert.equal(saved, 'not-admin')
      assert.deepEqual(await proofreaders.find(), { email: PROOFREADERS })
      assert.equal(
        await app.database.count(settingsChanges, { where: { field: 'proofreaders' } }),
        1,
      )
    } finally {
      await app.close()
    }
  })
})

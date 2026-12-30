import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createGoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { describe, it } from 'remix/test'

import { createFakeRegister } from './fake-register.server.ts'
import { createRegisterFiles } from './register-files.server.ts'

const SIGNAL = AbortSignal.timeout(5000)

const DECLARATION = {
  bytes: new Uint8Array([1, 2, 3]),
  folderId: 'fake-folder',
  id: 'fake-file',
  name: 'VDM-ABCD-EF Řezek.pdf',
  type: 'application/pdf',
} as const

function register() {
  let fake = createFakeRegister()
  let call = createGoogleAsk({
    area: 'register',
    account: {
      fetch: fake.fetch,
      token: async () => ({
        accessToken: 'fake',
        expiresAt: Temporal.Now.instant().add({ hours: 1 }),
        ok: true,
      }),
    },
    reportError: () => {},
  })
  return { fake, files: createRegisterFiles({ call, folderId: 'fake-root' }) }
}

describe('the folder of the declarations', () => {
  it('makes one folder for a year two people ask for at once', async () => {
    let { files } = register()
    let [one, another] = await Promise.all([
      files.yearFolder(2027, SIGNAL),
      files.yearFolder(2027, SIGNAL),
    ])
    assert.equal(one.status, 'ok')
    assert.deepEqual(one, another)
    assert.deepEqual(await files.yearFolder(2027, SIGNAL), one)
  })

  it('says that an ID is taken, and what Drive has under it', async () => {
    let { fake, files } = register()
    let look = () => files.look(DECLARATION.id, SIGNAL)
    assert.deepEqual(await look(), { status: 'ok', value: 'missing' })
    assert.deepEqual(await files.store(DECLARATION, SIGNAL), { status: 'ok', value: 'stored' })
    assert.deepEqual(await files.store(DECLARATION, SIGNAL), { status: 'ok', value: 'taken' })
    assert.deepEqual(await look(), { status: 'ok', value: 'stored' })
    fake.files[0]!.isBinned = true
    assert.deepEqual(await look(), { status: 'ok', value: 'binned' })
  })

  it('opens neither a declaration nor a year’s folder to the whole domain', async () => {
    let { fake, files } = register()
    await files.yearFolder(2027, SIGNAL)
    await files.store(DECLARATION, SIGNAL)
    assert.equal(fake.folders.size, 1)
    assert.equal(fake.files.length, 1)
    assert.deepEqual(fake.openToDomain, [])
  })
})

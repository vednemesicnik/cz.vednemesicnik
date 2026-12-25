import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createFakeRegister } from './fake-register.server.ts'
import { createRegisterCall } from './register-call.server.ts'
import { createRegisterSheet } from './register-sheet.server.ts'

const SIGNAL = AbortSignal.timeout(5000)

describe('a new link in a row of the members’ sheet', () => {
  it('changes one cell of the marked row, and says when there is no such row', async () => {
    let register = createFakeRegister()
    register.header = ['Poznámka', 'Podepsané prohlášení', 'Příjmení']
    register.rows = [
      { mark: 1, values: ['', 'https://external.test/one', 'Malá'] },
      { mark: 2, values: ['vlastní', 'https://external.test/two', 'Řezek'] },
    ]
    let sheet = createRegisterSheet({
      call: createRegisterCall({
        account: {
          fetch: register.fetch,
          token: async () => ({
            accessToken: 'fake',
            expiresAt: Temporal.Now.instant().add({ hours: 1 }),
            ok: true,
          }),
        },
        reportError: () => {},
      }),
      spreadsheetId: 'fake-sheet',
    })
    let layout = { header: register.header, tabId: 7 }

    let linked = await sheet.linkFile({ fileId: 'fake-file', layout, mark: 2 }, SIGNAL)
    let nobody = await sheet.linkFile({ fileId: 'fake-file', layout, mark: 3 }, SIGNAL)

    assert.equal(linked.status, 'ok')
    assert.equal(nobody.status, 'refused')
    assert.deepEqual(
      register.rows.map(({ values }) => values),
      [
        ['', 'https://external.test/one', 'Malá'],
        ['vlastní', 'https://drive.google.com/file/d/fake-file/view', 'Řezek'],
      ],
    )
  })
})

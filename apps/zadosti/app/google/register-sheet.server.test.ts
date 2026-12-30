import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createGoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { describe, it } from 'remix/test'

import { createFakeRegister, type FakeRegister } from './fake-register.server.ts'
import { REGISTER_COLUMNS, type RegisterEntry } from './register-row.ts'
import { createRegisterSheet } from './register-sheet.server.ts'

const SIGNAL = AbortSignal.timeout(5000)

const ENTRY: RegisterEntry = {
  address: 'Dlouhá 1, Praha',
  birthDate: '2001-05-14',
  decidedOn: Temporal.PlainDate.from('2026-12-12'),
  email: 'adam.rezek@external.test',
  fileId: 'fake-file',
  firstName: 'Adam',
  lastName: 'Řezek',
  phone: '',
}

function sheetOn(register: FakeRegister) {
  return createRegisterSheet({
    call: createGoogleAsk({
      area: 'register',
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
}

describe('a new row of the members’ sheet', () => {
  it('is the first one of a sheet with nobody in it', async () => {
    let register = createFakeRegister()
    let layout = { header: register.header, tabId: 7 }

    let written = await sheetOn(register).write({ entry: ENTRY, layout, mark: 1 }, SIGNAL)

    assert.equal(written.status, 'ok')
    assert.deepEqual(
      register.rows.map(({ mark }) => mark),
      [1],
    )
  })

  it('lands under a row that has only one cell filled, in any column', async () => {
    let { header } = createFakeRegister()
    for (let column of header.keys()) {
      let register = createFakeRegister()
      let values = header.map((_, index) => (index === column ? 'ručně' : ''))
      register.rows = [{ mark: null, values }]

      await sheetOn(register).write({ entry: ENTRY, layout: { header, tabId: 7 }, mark: 1 }, SIGNAL)

      assert.deepEqual(register.rows[0], { mark: null, values }, header[column])
      assert.equal(register.rows[1]?.mark, 1, header[column])
      assert.equal(register.rows[1]?.values[0], ENTRY.firstName, header[column])
    }
  })

  it('is not written once somebody has moved a column', async () => {
    let register = createFakeRegister()
    let layout = { header: [...register.header], tabId: 7 }
    register.header.unshift('Poznámka')

    let written = await sheetOn(register).write({ entry: ENTRY, layout, mark: 1 }, SIGNAL)

    assert.equal(written.status, 'refused')
    assert.deepEqual(register.rows, [])
  })
})

describe('the columns of the members’ sheet', () => {
  it('are all needed but the one only a person fills', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let register = createFakeRegister()
    let sheet = sheetOn(register)
    register.header = [...REGISTER_COLUMNS]
    assert.equal((await sheet.layout(SIGNAL)).status, 'ok')
    for (let name of REGISTER_COLUMNS) {
      register.header = REGISTER_COLUMNS.filter((each) => each !== name)
      assert.equal((await sheet.layout(SIGNAL)).status, 'refused', name)
    }
  })
})

describe('a new link in a row of the members’ sheet', () => {
  it('changes one cell of the marked row, and says when there is no such row', async () => {
    let register = createFakeRegister()
    register.header = ['Poznámka', 'Podepsané prohlášení', 'Příjmení']
    register.rows = [
      { mark: 1, values: ['', 'https://external.test/one', 'Malá'] },
      { mark: 2, values: ['vlastní', 'https://external.test/two', 'Řezek'] },
    ]
    let sheet = sheetOn(register)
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

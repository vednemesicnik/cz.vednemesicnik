import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { addPerson, settingsChangesDatabase } from './fixtures/settings-changes-database.ts'
import { readPersonNames } from './person-names.server.ts'

describe('the names of an app’s people', () => {
  it('adds the address only to a name two people have', async () => {
    let opened = await settingsChangesDatabase()
    try {
      await addPerson(opened, 'editor', 'jan.novak@vednemesicnik.test', 'Jan Novák')
      await addPerson(opened, 'treasurer', 'novak.jan@vednemesicnik.test', 'Jan Novák')
      await addPerson(opened, 'marie', 'marie.horakova@vednemesicnik.test', 'Marie Horáková')

      assert.deepEqual(Object.fromEntries(await readPersonNames(opened.database)), {
        editor: { email: 'jan.novak@vednemesicnik.test', name: 'Jan Novák' },
        marie: { email: null, name: 'Marie Horáková' },
        treasurer: { email: 'novak.jan@vednemesicnik.test', name: 'Jan Novák' },
      })
    } finally {
      await opened.close()
    }
  })

  it('calls somebody without a name by the address', async () => {
    let opened = await settingsChangesDatabase()
    try {
      await addPerson(opened, 'first', 'jana.novakova@vednemesicnik.test', null)
      await addPerson(opened, 'second', 'eva.kralova@vednemesicnik.test', '')

      assert.deepEqual(Object.fromEntries(await readPersonNames(opened.database)), {
        first: { email: 'jana.novakova@vednemesicnik.test', name: null },
        second: { email: 'eva.kralova@vednemesicnik.test', name: null },
      })
    } finally {
      await opened.close()
    }
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { requestKinds } from './request-kinds.ts'
import { groupField, settingsField } from './settings-fields.ts'

describe('settingsField', () => {
  let kinds = requestKinds({ hasRoster: false })

  it('names the group of a kind by what the kind asks for', () => {
    assert.equal(
      settingsField(kinds, groupField('donation')).noun,
      'skupina pro žádosti o potvrzení o daru',
    )
  })

  it('keeps a change of a kind the app no longer has', () => {
    assert.equal(settingsField(kinds, groupField('enrolment')).noun, 'skupina pro žádosti')
  })
})

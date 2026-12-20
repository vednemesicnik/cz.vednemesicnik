import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { parseDeclineForm } from './decision-form.ts'

function form(name: string, value: string): FormData {
  let data = new FormData()
  data.set(name, value)
  return data
}

describe('the decline form', () => {
  it('reads the reason trimmed, with its line breaks as the applicant sees them', () => {
    assert.deepEqual(parseDeclineForm(form('reason', '  Nejste členem.\r\nNapište nám. ')), {
      errors: {},
      values: { reason: 'Nejste členem.\nNapište nám.' },
    })
  })

  it('wants a reason, and keeps one over the limit whole', () => {
    let long = 'a'.repeat(1001)

    assert.deepEqual(parseDeclineForm(form('reason', ' \n ')).errors, { reason: 'missing' })
    assert.deepEqual(parseDeclineForm(form('reason', long)), {
      errors: { reason: 'long' },
      values: { reason: long },
    })
    assert.deepEqual(parseDeclineForm(form('reason', 'a'.repeat(1000))).errors, {})
  })
})

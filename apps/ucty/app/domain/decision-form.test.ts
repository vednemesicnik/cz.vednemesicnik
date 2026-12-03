import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { parseDeclineForm, parseDoneForm } from './decision-form.ts'

const DOMAIN = 'vednemesicnik.test'

function form(name: string, value: string): FormData {
  let data = new FormData()
  data.set(name, value)
  return data
}

describe('the decision forms', () => {
  it('reads the created address trimmed and lower-cased', () => {
    assert.deepEqual(
      parseDoneForm(form('createdAddress', '  Petr.Maly2@VEDNEMESICNIK.test '), DOMAIN),
      { errors: {}, values: { createdAddress: 'petr.maly2@vednemesicnik.test' } },
    )
  })

  it('names one problem of the address, in the drawn order', () => {
    let problemOf = (value: string) =>
      parseDoneForm(form('createdAddress', value), DOMAIN).errors.createdAddress

    assert.equal(problemOf('   '), 'missing')
    assert.equal(problemOf(`${'a'.repeat(250)}@x.cz`), 'long')
    assert.equal(problemOf('petr.maly'), 'format')
    assert.equal(problemOf('@vednemesicnik.test'), 'format')
    assert.equal(problemOf('petr maly@vednemesicnik.test'), 'format')
    assert.equal(problemOf('petr@maly@vednemesicnik.test'), 'format')
    assert.equal(problemOf('petr.maly@external.test'), 'domain')
    assert.equal(problemOf('petr.maly@'), 'domain')
  })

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

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { parseEnrolmentForm } from './enrolment-form.ts'

const JAN = {
  email: 'Jan.Kovar@external.test',
  firstName: 'Jan',
  interest: 'Psaní reportáží.\r\nObčas focení.',
  lastName: 'Kovář',
  phone: '604 123 456',
}

function formOf(fields: Partial<typeof JAN> = {}): FormData {
  let form = new FormData()
  for (let [name, value] of Object.entries({ ...JAN, ...fields })) form.set(name, value)
  return form
}

describe('the enrolment’s form', () => {
  it('reads what was typed, the phone with its spaces', () => {
    assert.deepEqual(parseEnrolmentForm(formOf({ firstName: '  Jan\u00a0 Karel ' })), {
      errors: {},
      values: { ...JAN, firstName: 'Jan Karel', interest: 'Psaní reportáží.\nObčas focení.' },
    })
  })

  it('needs everything but the interest', () => {
    assert.deepEqual(parseEnrolmentForm(new FormData()).errors, {
      email: 'format',
      firstName: 'missing',
      lastName: 'missing',
      phone: 'missing',
    })
  })

  it('names a field over its limit and keeps its text', () => {
    let long = formOf({
      firstName: 'J'.repeat(50),
      interest: 'a'.repeat(1001),
      lastName: 'K'.repeat(49),
      phone: '604 123',
    })
    let { errors, values } = parseEnrolmentForm(long)
    assert.deepEqual(errors, { firstName: 'long', interest: 'long', phone: 'format' })
    assert.equal(values.interest.length, 1001)
  })

  it('counts a line break once, as the browser’s field does', () => {
    let interest = `${'a'.repeat(998)}\r\nb`
    assert.deepEqual(parseEnrolmentForm(formOf({ interest })).errors, {})
  })
})

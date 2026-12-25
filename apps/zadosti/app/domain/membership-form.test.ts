import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { parseMembershipForm } from './membership-form.ts'

const TODAY = Temporal.PlainDate.from('2026-12-25')

const TEREZA = {
  address: 'Lannova 12, 370 01 České Budějovice',
  birthDate: '14. 5. 2009',
  email: 'tereza@external.test',
  firstName: 'Tereza',
  lastName: 'Malá',
  phone: '604 123 456',
}

function parse(changes: Partial<typeof TEREZA> = {}) {
  let form = new FormData()
  for (let [name, value] of Object.entries({ ...TEREZA, ...changes })) form.set(name, value)
  return parseMembershipForm(form, TODAY)
}

describe('parseMembershipForm', () => {
  it('reads the date to store and keeps what was typed', () => {
    assert.deepEqual(parse(), { birthDate: '2009-05-14', errors: {}, values: TEREZA })
  })

  it('takes a form without a phone', () => {
    assert.deepEqual(parse({ phone: '' }).errors, {})
  })

  it('makes the spaces and lines of a pasted address one line', () => {
    let { values } = parse({ address: ' Lannova 12\r\n370 01  České Budějovice ' })
    assert.equal(values.address, 'Lannova 12 370 01 České Budějovice')
  })

  it('names every field to mend', () => {
    let { birthDate, errors } = parse({
      address: 'a'.repeat(301),
      birthDate: '30. 2. 2009',
      email: 'tereza',
      firstName: '',
      lastName: 'a'.repeat(101),
      phone: '123',
    })
    assert.equal(birthDate, null)
    assert.deepEqual(errors, {
      address: 'long',
      birthDate: 'calendar',
      email: 'format',
      firstName: 'missing',
      lastName: 'long',
      phone: 'format',
    })
  })

  it('takes the longest name and address that fit', () => {
    let { errors } = parse({ address: 'a'.repeat(300), firstName: 'a'.repeat(100) })
    assert.deepEqual(errors, {})
  })
})

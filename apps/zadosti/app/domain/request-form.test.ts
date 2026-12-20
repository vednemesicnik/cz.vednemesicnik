import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { contactEmail, parseNameForm, parseRequestForm } from './request-form.ts'

const DOMAIN = 'vednemesicnik.test'

function form(fields: Record<string, string>): FormData {
  let data = new FormData()
  for (let [name, value] of Object.entries({
    email: 'petr.maly@external.test',
    firstName: 'Petr',
    kind: 'member',
    lastName: 'Malý',
    message: '',
    ...fields,
  })) {
    data.set(name, value)
  }
  return data
}

describe('the request form', () => {
  it('reads a filled-in form, trimmed', () => {
    let parsed = parseRequestForm(form({ firstName: '  Petr ' }), DOMAIN)
    assert.deepEqual(parsed, {
      errors: {},
      refused: false,
      values: {
        email: 'petr.maly@external.test',
        firstName: 'Petr',
        kind: 'member',
        lastName: 'Malý',
        message: '',
      },
    })
  })

  it('names what a person can mend', () => {
    let parsed = parseRequestForm(form({ email: 'petr', firstName: '', lastName: ' ' }), DOMAIN)
    assert.equal(parsed.refused, false)
    if (parsed.refused) return
    assert.deepEqual(parsed.errors, { email: 'format', firstName: 'missing', lastName: 'missing' })
  })

  it('refuses a contact address on the association’s domain', () => {
    let parsed = parseRequestForm(form({ email: 'Petr.Maly@Vednemesicnik.test' }), DOMAIN)
    assert.equal(parsed.refused === false && parsed.errors.email, 'association')
  })

  it('refuses a field over its limit and a kind not offered before anything else', () => {
    let overLimit: Record<string, string>[] = [
      { firstName: 'a'.repeat(61) },
      { lastName: 'a'.repeat(61) },
      { message: 'a'.repeat(1001) },
      { email: `${'a'.repeat(250)}@external.test` },
      { kind: 'owner' },
    ]
    for (let fields of overLimit) {
      assert.deepEqual(
        parseRequestForm(form(fields), DOMAIN),
        { refused: true },
        Object.keys(fields)[0],
      )
    }
    assert.equal(parseRequestForm(form({ message: 'a'.repeat(1000) }), DOMAIN).refused, false)
  })

  it('compares the contact address in lower case', () => {
    let parsed = parseRequestForm(form({ email: 'Petr.Maly@External.test' }), DOMAIN)
    assert.equal(parsed.refused === false && contactEmail(parsed.values), 'petr.maly@external.test')
  })
})

describe('the name the administrator corrects', () => {
  it('reads it trimmed and names an empty or a long field', () => {
    let data = new FormData()
    data.set('firstName', '  Petr ')
    data.set('lastName', 'M'.repeat(61))

    assert.deepEqual(parseNameForm(data), {
      errors: { lastName: 'long' },
      values: { firstName: 'Petr', lastName: 'M'.repeat(61) },
    })
    assert.deepEqual(parseNameForm(new FormData()).errors, {
      firstName: 'missing',
      lastName: 'missing',
    })
  })
})

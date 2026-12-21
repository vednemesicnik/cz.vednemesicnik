import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  donationFormValues,
  donationScope,
  donationYears,
  parseDonationForm,
  readDonationForm,
} from './donation-form.ts'

const AT = Temporal.Instant.from('2026-12-21T10:00:00Z')

const PERSON = {
  account: ['1234567899/0800'],
  birthDate: '14. 5. 1990',
  city: 'České Budějovice',
  donorType: 'person',
  email: 'Jana.Novotna@external.test',
  firstName: 'Jana',
  lastName: 'Novotná',
  message: '',
  postalCode: '370 01',
  street: 'Květná 12',
  year: '2025',
}

function formOf(fields: Record<string, string | string[]>): FormData {
  let form = new FormData()
  for (let [name, value] of Object.entries({ ...PERSON, ...fields })) {
    for (let each of [value].flat()) form.append(name, each)
  }
  return form
}

function parse(fields: Record<string, string | string[]> = {}) {
  return parseDonationForm(formOf(fields), AT)
}

function errorsOf(fields: Record<string, string | string[]>) {
  let parsed = parse(fields)
  return parsed.outcome === 'invalid' ? parsed.errors : parsed.outcome
}

describe('the donor’s form', () => {
  it('offers the last three years by the clock in Prague', () => {
    assert.deepEqual(donationYears(AT), [2025, 2024, 2023])
    assert.deepEqual(
      donationYears(Temporal.Instant.from('2026-12-31T23:30:00Z')),
      [2026, 2025, 2024],
    )
  })

  it('reads a person’s donation into the shape it is stored in', () => {
    let parsed = parse({ account: ['1234567899/0800', ''] })
    assert.ok(parsed.outcome === 'valid')
    assert.equal(parsed.contactEmail, 'jana.novotna@external.test')
    assert.deepEqual(parsed.donation, {
      accounts: ['1234567899/0800'],
      city: 'České Budějovice',
      donor: {
        birthDate: '1990-05-14',
        firstName: 'Jana',
        lastName: 'Novotná',
        type: 'person',
      },
      postalCode: '37001',
      street: 'Květná 12',
      year: 2025,
    })
  })

  it('asks each donor type for its own fields and leaves the others unread', () => {
    let company = parse({
      birthDate: 'nesmysl',
      companyName: 'Papírna U Řeky, s. r. o.',
      companyNumber: '12345679',
      donorType: 'company',
      firstName: '',
    })
    assert.ok(company.outcome === 'valid')
    assert.deepEqual(company.donation.donor, {
      companyName: 'Papírna U Řeky, s. r. o.',
      companyNumber: '12345679',
      type: 'company',
    })
    assert.deepEqual(errorsOf({ companyNumber: '12345678', donorType: 'sole_trader' }), {
      companyNumber: 'digits',
    })
    assert.deepEqual(errorsOf({ donorType: 'company' }), {
      companyName: 'missing',
      companyNumber: 'format',
    })
  })

  it('names what is wrong with every field at once', () => {
    let errors = errorsOf({
      account: ['1234567898/0800'],
      birthDate: '31. 2. 1990',
      city: '',
      email: 'jana',
      firstName: '',
      lastName: 'ř'.repeat(61),
      message: 'a'.repeat(1001),
      postalCode: '3700',
      street: 'a'.repeat(201),
    })
    assert.deepEqual(errors, {
      accounts: new Map([[0, 'czech-digits']]),
      birthDate: 'calendar',
      city: 'missing',
      email: 'format',
      firstName: 'missing',
      lastName: 'long',
      message: 'long',
      postalCode: 'format',
      street: 'long',
    })
  })

  it('refuses what only a forged form sends', () => {
    assert.equal(parse({ year: '2026' }).outcome, 'refused')
    assert.equal(parse({ donorType: 'foundation' }).outcome, 'refused')
    assert.equal(parse({ account: Array(11).fill('') }).outcome, 'refused')
    assert.equal(parse({ year: '2021' }).outcome, 'refused')
  })

  it('takes the year a form drawn before New Year still offered', () => {
    let parsed = parse({ year: '2022' })
    assert.ok(parsed.outcome === 'valid')
    assert.equal(parsed.donation.year, 2022)
  })

  it('names a text pasted into a number’s field instead of refusing the form', () => {
    let pasted = 'Dobrý den, '.repeat(30)
    assert.deepEqual(errorsOf({ account: [pasted], birthDate: pasted, postalCode: pasted }), {
      accounts: new Map([[0, 'format']]),
      birthDate: 'format',
      postalCode: 'format',
    })
  })

  it('draws a stored donation again as it can be sent', () => {
    let parsed = parse({ message: 'Ve dvou splátkách.' })
    assert.ok(parsed.outcome === 'valid')
    let values = donationFormValues(parsed.donation, parsed)
    assert.equal(values.birthDate, '14. 5. 1990')
    assert.equal(values.postalCode, '370 01')
    let again = parse({
      account: [...values.accounts],
      birthDate: values.birthDate,
      postalCode: values.postalCode,
    })
    assert.ok(again.outcome === 'valid')
    assert.deepEqual(again.donation, parsed.donation)
  })

  it('keeps what was typed, unchecked, for a form drawn with an account more', () => {
    let values = readDonationForm(formOf({ account: ['12', ''], postalCode: 'x' }), AT)
    assert.deepEqual(values?.accounts, ['12', ''])
    assert.equal(values?.postalCode, 'x')
  })

  it('tells one donor’s requests apart by the year and who they are', () => {
    let donor = { companyName: 'Papírna', companyNumber: '12345679', type: 'company' } as const
    let donation = { accounts: [], city: '', donor, postalCode: '', street: '', year: 2025 }
    assert.equal(donationScope(donation), '2025 12345679')
    assert.notEqual(donationScope({ ...donation, year: 2024 }), donationScope(donation))
  })
})

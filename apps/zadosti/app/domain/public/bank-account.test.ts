import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { bankAccountIdentity, readBankAccount, shownBankAccount } from './bank-account.ts'

function problemOf(typed: string) {
  let reading = readBankAccount(typed)
  return reading.ok ? null : reading.problem
}

function accountOf(typed: string) {
  let reading = readBankAccount(typed)
  return reading.ok ? reading.account : null
}

describe('a donor’s bank account', () => {
  it('reads a Czech number however it is spaced or padded', () => {
    assert.equal(accountOf('1234567899/0800'), '1234567899/0800')
    assert.equal(accountOf(' 1234567899 / 0800 '), '1234567899/0800')
    assert.equal(accountOf('000000-0019000107/0300'), '19000107/0300')
    assert.equal(accountOf('19–2000145399/0800'), '19-2000145399/0800')
  })

  it('takes the accounts of the drawings', () => {
    for (let account of [
      '2400500118/2010',
      '1100200303/0100',
      '4300211/0600',
      '2900418364/0800',
      '7700100207/5500',
      '5500119/0300',
      '9100200/0100',
    ]) {
      assert.equal(accountOf(account), account, account)
    }
  })

  it('finds a digit that does not fit, in the number and in the prefix', () => {
    assert.equal(problemOf('1234567898/0800'), 'czech-digits')
    assert.equal(problemOf('18-2000145399/0800'), 'czech-digits')
    assert.equal(problemOf('0/0800'), 'czech-digits')
  })

  it('asks for the bank’s code of a number without one', () => {
    assert.equal(problemOf('1234567899'), 'bank-code')
    assert.equal(problemOf('1234567899/08'), 'bank-code')
  })

  it('reads an IBAN in any case and spacing, and finds a wrong character', () => {
    assert.equal(accountOf('sk75 0900 0000 0012 3456 7899'), 'SK7509000000001234567899')
    assert.equal(problemOf('SK75 0900 0000 0012 3456 7898'), 'iban-digits')
    assert.equal(problemOf('CZ65 0800 0000 1920 0014 539'), 'iban-digits')
  })

  it('takes nothing else', () => {
    for (let typed of ['', 'účet u spořitelny', '12345678901/0800', '1234567899/08000']) {
      assert.equal(problemOf(typed), 'format', typed)
    }
  })

  it('knows a Czech number and its IBAN as one account', () => {
    assert.equal(
      bankAccountIdentity('19-2000145399/0800'),
      bankAccountIdentity(accountOf('CZ65 0800 0000 1920 0014 5399')!),
    )
    assert.notEqual(bankAccountIdentity('1234567899/0800'), bankAccountIdentity('1234567899/0100'))
  })

  it('shows an IBAN in fours and a Czech number as it is', () => {
    assert.equal(shownBankAccount('SK7509000000001234567899'), 'SK75 0900 0000 0012 3456 7899')
    assert.equal(shownBankAccount('1234567899/0800'), '1234567899/0800')
  })
})

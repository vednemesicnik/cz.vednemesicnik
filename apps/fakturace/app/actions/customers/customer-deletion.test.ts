import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import { namedAuthor } from '../../domain/person.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { archiveEffect, invoicesHeld, plansHeld, wayToDelete } from './customer-deletion.ts'

const TODAY = Temporal.PlainDate.from('2026-07-28')

function day(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

function aPlan(overrides: Partial<RecurrencePlan> = {}): RecurrencePlan {
  return {
    created: null,
    customerId: 'c6',
    end: { kind: 'when-switched-off' },
    ended: null,
    id: 'r1',
    issued: 0,
    items: [],
    lastIssuedOn: null,
    name: 'Předplatné periodik',
    orderNumber: '',
    outcome: 'issued',
    paused: null,
    period: 'monthly',
    startsOn: day('2026-09-01'),
    updated: null,
    waitingSince: null,
    ...overrides,
  }
}

function plain(text: string): string {
  return text.replaceAll('\u00a0', ' ')
}

describe('what has to go before a customer can', () => {
  let way = (draftCount: number, invoiceCount: number, plans: RecurrencePlan[]) =>
    plain(wayToDelete({ draftCount, invoiceCount, plans }) ?? '')

  it('is the drafts, or the standing orders, or both', () => {
    assert.match(way(1, 1, []), /^Po smazání konceptu/)
    assert.match(way(3, 3, []), /^Po smazání všech konceptů/)
    assert.match(way(0, 0, [aPlan()]), /^Po smazání pravidla/)
    assert.match(way(0, 0, [aPlan(), aPlan({ id: 'r2' })]), /^Po smazání všech pravidel/)
    assert.match(way(1, 1, [aPlan()]), /žádný koncept ani pravidlo opakování/)
  })

  it('is nothing where an issued invoice or its standing order stays for good', () => {
    assert.equal(way(1, 2, []), '')
    assert.equal(way(1, 1, [aPlan({ issued: 1 })]), '')
  })
})

describe('the invoices that hold a customer', () => {
  it('say one amount, and how many of them are late', () => {
    assert.equal(
      plain(invoicesHeld(5, 1680000, 1)),
      '5 faktur · nezaplaceno 16 800,00 Kč · 1 faktura po splatnosti',
    )
    assert.match(plain(invoicesHeld(3, 3200000, 0)), / · nic po splatnosti$/)
  })

  it('do not claim that somebody paid when nothing is owed', () => {
    assert.equal(plain(invoicesHeld(3, 0, 0)), '3 faktury · nic nezbývá k zaplacení')
  })
})

describe('the standing orders that hold a customer', () => {
  let ended = { at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(), by: namedAuthor('Marek Vzorový') }

  it('name one alone, with its first or its next day', () => {
    assert.equal(
      plain(plansHeld([aPlan()], TODAY)),
      '1 pravidlo „Předplatné periodik“, první vystavení 1. 9. 2026',
    )
    assert.match(
      plain(plansHeld([aPlan({ issued: 2, lastIssuedOn: day('2026-07-01') })], TODAY)),
      /příští vystavení/,
    )
  })

  it('count several, with the nearest day of those that still run', () => {
    assert.equal(
      plain(plansHeld([aPlan(), aPlan({ ended, id: 'r2' })], TODAY).replace(/„.*“/, '')),
      '2 pravidla, příští vystavení 1. 9. 2026',
    )
  })

  it('say when none of them issues anything', () => {
    assert.equal(plain(plansHeld([aPlan({ ended })], TODAY)), '1 pravidlo, teď nic nevystavuje')
  })
})

describe('what the archive does', () => {
  it('pauses only what is running', () => {
    assert.doesNotMatch(archiveEffect(0), /pozastaví/)
    assert.match(plain(archiveEffect(1)), /Pravidlo opakování se pozastaví/)
    assert.match(plain(archiveEffect(2)), /Pozastaví se 2 pravidla opakování/)
    assert.match(plain(archiveEffect(5)), /Pozastaví se 5 pravidel opakování/)
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import type { RecurrencePlan } from '../domain/recurrence.ts'
import { namedAuthor } from '../domain/person.ts'
import {
  archiveOffer,
  asClause,
  deletionReason,
  invoiceCounts,
  planCounts,
} from './customer-deletion.ts'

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

describe('why a customer cannot be deleted', () => {
  it('names both when both hold it', () => {
    assert.match(deletionReason(5, 2), /Drží ho dvě věci/)
  })

  it('talks only about the accounting when only invoices hold it', () => {
    let reason = deletionReason(3, 0)

    assert.match(reason, /Má vystavené faktury a ty musí zůstat v účetnictví/)
    assert.ok(!reason.includes('pravidl' + 'a, ze kterých'))
  })

  /*
   * The whole point of the third wording: no document exists, so the accounting argument is
   * not merely secondary here, it is untrue. Reaching for it anyway would be answering with
   * a reason that does not apply.
   */
  it('says nothing about accounting when no invoice was ever issued', () => {
    let reason = deletionReason(0, 1)

    assert.ok(!reason.includes('účetnictví'))
    assert.match(reason, /Faktura mu ještě žádná nevznikla/)
  })

  it('always closes with the rule itself', () => {
    for (let reason of [deletionReason(5, 2), deletionReason(3, 0), deletionReason(0, 1)]) {
      assert.match(reason, /Smazat jde jen odběratel bez jediné faktury a bez pravidla\./)
    }
  })
})

describe('the invoice line of the tally', () => {
  it('is absent when there are no invoices', () => {
    assert.equal(invoiceCounts(0, 0, 0), null)
  })

  /* One amount only — the same one the list's "dluží" column shows. */
  it('gives what is unpaid, and counts the overdue beside it without a second amount', () => {
    let line = invoiceCounts(5, 1680000, 1)

    assert.equal(line?.figure, '5')
    assert.match(line?.detail ?? '', /nezaplaceno/)
    assert.match(line?.detail ?? '', /z toho 1 po splatnosti/)
    // The overdue half carries no money of its own.
    assert.equal((line?.detail.match(/Kč/g) ?? []).length, 1)
  })

  it('says so when nothing is late yet', () => {
    assert.match(invoiceCounts(3, 3200000, 0)?.detail ?? '', /vše ve splatnosti/)
  })

  it('says so when nothing is owed at all', () => {
    assert.match(invoiceCounts(3, 0, 0)?.detail ?? '', /vše zaplaceno/)
  })
})

describe('the rule line of the tally', () => {
  it('is absent when there is no rule', () => {
    assert.equal(planCounts([], TODAY), null)
  })

  /* At one, the name is the useful fact — "1 běžící pravidlo" alone tells nobody which. */
  it('names a single running rule and dates its first issue', () => {
    let line = planCounts([aPlan()], TODAY)

    assert.equal(line?.figure, '1')
    assert.match(line?.detail ?? '', /běžící pravidlo „Předplatné periodik“/)
    assert.match(line?.detail ?? '', /první vystavení 1\. 9\. 2026/)
  })

  /* "První" and "nejbližší" are the same date and a different promise. */
  it('calls it the nearest issue once the rule has written something', () => {
    let line = planCounts([aPlan({ issued: 2, lastIssuedOn: day('2026-07-01') })], TODAY)

    assert.match(line?.detail ?? '', /nejbližší vystavení/)
  })

  it('counts the ended ones separately', () => {
    let line = planCounts(
      [
        aPlan(),
        aPlan({ id: 'r2' }),
        aPlan({
          ended: {
            at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
            by: namedAuthor('Marek Vzorový'),
          },
          id: 'r3',
        }),
      ],
      TODAY,
    )

    assert.equal(line?.figure, '2')
    assert.match(line?.detail ?? '', /· 1 ukončená/)
  })

  it('still reports rules that hold the record but will never fire', () => {
    let ended = aPlan({
      ended: { at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(), by: namedAuthor('Marek Vzorový') },
    })
    let line = planCounts([ended], TODAY)

    assert.equal(line?.figure, '1')
    assert.match(line?.detail ?? '', /žádné nevystavuje/)
  })

  /* "1 pravidla" is what a hard-coded plural produces, and it is what this catches. */
  it('declines the noun at one, at two and at five', () => {
    let ended = (id: string) =>
      aPlan({
        ended: {
          at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
          by: namedAuthor('Marek Vzorový'),
        },
        id,
      })

    assert.match(planCounts([ended('a')], TODAY)?.detail ?? '', /^pravidlo,/)
    assert.match(planCounts([ended('a'), ended('b')], TODAY)?.detail ?? '', /^pravidla,/)
    assert.match(
      planCounts(['a', 'b', 'c', 'd', 'e'].map(ended), TODAY)?.detail ?? '',
      /^pravidel,/,
    )
  })
})

describe('what archiving offers instead', () => {
  it('leaves out the pausing when there is nothing to pause', () => {
    let offer = archiveOffer(0)

    assert.ok(!offer.includes('pozastaví'))
    assert.match(offer, /historie zůstane/)
  })

  it('says the rule will be paused and will not restart by itself', () => {
    assert.match(archiveOffer(1), /pravidlo se pozastaví/)
    assert.match(archiveOffer(1), /samo nerozjede/)
  })

  it('counts them when there are several', () => {
    assert.match(archiveOffer(2), /2 pravidla se pozastaví/)
    assert.match(archiveOffer(2), /samy nerozjedou/)
  })
})

describe('the offer reused as a clause', () => {
  /* "Archivovat: Zmizí z výběru" — a capital after a colon is the tell that one sentence
     was dropped into another without being made to fit. */
  it('lowercases the opening so it reads on from the colon', () => {
    assert.match(asClause(archiveOffer(1)), /^zmizí z výběru/)
  })

  it('leaves the rest of the sentence exactly as it was', () => {
    let offer = archiveOffer(2)

    assert.equal(asClause(offer).slice(1), offer.slice(1))
  })
})

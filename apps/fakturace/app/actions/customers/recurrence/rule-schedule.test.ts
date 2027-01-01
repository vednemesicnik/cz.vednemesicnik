import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import { AUTHOR, REFERENCE, savedPlan } from '../../../data/test-data.server.ts'
import {
  emptyRecurrenceFormValues,
  type RecurrenceFormValues,
  toRecurrenceFormValues,
} from '../../../domain/recurrence-form.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { ruleSchedule, scheduleValues } from './rule-schedule.ts'

function day(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

function said({ callout }: ReturnType<typeof ruleSchedule>): string {
  return [callout.title, ...callout.sentences].join(' | ').replaceAll('\u00a0', ' ')
}

function forNew(overrides: Partial<RecurrenceFormValues>): string {
  let values = {
    ...emptyRecurrenceFormValues(''),
    period: 'monthly',
    startsOn: '2026-08-01',
    ...overrides,
  }
  return said(ruleSchedule(values, null, REFERENCE))
}

function forSaved(
  overrides: Partial<RecurrencePlan>,
  changed: Partial<RecurrenceFormValues> = {},
): string {
  let plan = savedPlan(overrides)
  return said(ruleSchedule({ ...toRecurrenceFormValues(plan), ...changed }, plan, REFERENCE))
}

describe('ruleSchedule for a new rule', () => {
  it('asks for what the dates still wait for', () => {
    let title = 'Termíny zatím nelze určit | '
    assert.equal(
      forNew({ period: '', startsOn: '' }),
      `${title}Vyberte četnost a zadejte datum prvního vystavení.`,
    )
    assert.equal(forNew({ period: '' }), `${title}Vyberte četnost.`)
    assert.equal(forNew({ startsOn: '' }), `${title}Zadejte datum prvního vystavení.`)
    assert.equal(forNew({ endKind: 'after-count' }), `${title}Zadejte celé číslo větší než nula.`)
  })

  it('names the first date, the two after it and the last one', () => {
    let left = 'Faktury se začnou vystavovat až po uložení pravidla a každou odešlete sami.'
    let first = 'První faktura 1. 8. 2026 · měsíčně | '
    assert.equal(forNew({}), `${first}Další termíny jsou 1. 9. a 1. 10. | ${left}`)
    assert.equal(
      forNew({ endCount: '12', endKind: 'after-count' }),
      `${first}Další termíny jsou 1. 9. a 1. 10., poslední je 1. 7. 2027. | ${left}`,
    )
  })

  it('names no date twice where the rule is short', () => {
    let count = (endCount: string) => forNew({ endCount, endKind: 'after-count' })
    assert.match(count('3'), /\| Další termíny jsou 1\. 9\. a 1\. 10\. \|/)
    assert.match(count('2'), /\| Další termín je 1\. 9\. \|/)
    assert.doesNotMatch(count('1'), /Další/)
  })

  it('writes the year where the dates cross into another one', () => {
    assert.match(forNew({ period: 'quarterly' }), /Další termíny jsou 1\. 11\. a 1\. 2\. 2027\. \|/)
  })

  it('says that nothing is issued for the dates before today', () => {
    assert.equal(
      forNew({ startsOn: '2026-05-10' }),
      'První faktura 10. 8. 2026 | Zadaný začátek 10. 5. 2026 už je v minulosti. | Za vynechané termíny se faktury zpětně nevystaví.',
    )
  })

  it('speaks of drafts where the rule leaves them', () => {
    assert.match(
      forNew({ outcome: 'draft' }),
      /^První koncept 1\. 8\. 2026 · měsíčně .*Každý koncept zkontrolujete, fakturu vystavíte a odešlete\.$/,
    )
  })

  it('warns that the day it ends on has passed', () => {
    let schedule = ruleSchedule(
      {
        ...emptyRecurrenceFormValues(''),
        endKind: 'on-date',
        endOn: '2026-06-30',
        period: 'monthly',
        startsOn: '2026-05-01',
      },
      null,
      REFERENCE,
    )
    assert.ok(schedule.callout.isWarning)
    assert.equal(schedule.sample, null)
    assert.equal(
      said(schedule),
      'Další faktura už nevznikne | Datum konce 30. 6. 2026 už uplynulo.',
    )
  })
})

describe('ruleSchedule for a rule being edited', () => {
  let run = { issued: 2, lastIssuedOn: day('2026-07-01'), startsOn: day('2026-06-01') }

  it('says from which invoice the changes hold', () => {
    assert.equal(
      forSaved(run),
      'Příští faktura 1. 8. 2026 | Další termíny jsou 1. 9. a 1. 10. | Změny se projeví až od této faktury. | Vystavené faktury ani stávající koncepty se nezmění.',
    )
  })

  it('says when a paused one would go on', () => {
    let paused = { at: REFERENCE.toZonedDateTime(TIME_ZONE).toInstant(), by: AUTHOR }
    assert.equal(
      forSaved({ ...run, paused }),
      'Pravidlo zůstane pozastavené | Pokud ho teď zapnete, příští termín připadne na 1. 8. 2026.',
    )
  })

  it('counts the dates past where none is left', () => {
    let after = (count: number, issued = count) =>
      forSaved({ ...run, end: { count, kind: 'after-count' }, issued })
    let title = 'Další faktura už nevznikne'
    assert.equal(after(1), `${title} | Jediný termín už proběhl.`)
    assert.equal(after(2), `${title} | Proběhly 2 z 2 termínů.`)
    assert.equal(after(8), `${title} | Proběhlo 8 z 8 termínů.`)
    assert.equal(after(2, 5), title)
  })

  it('says that one with its end moved issues again', () => {
    assert.match(
      forSaved({ ...run, end: { count: 2, kind: 'after-count' } }, { endCount: '6' }),
      /^Příští faktura 1\. 8\. 2026 .*Po uložení se faktury začnou znovu vystavovat\. \| Za vynechané termíny se zpětně nevystaví\.$/,
    )
  })
})

describe('the sample for the marks', () => {
  it('is the next date with what each mark becomes on it', () => {
    let values = { ...emptyRecurrenceFormValues(''), period: 'monthly', startsOn: '2026-08-01' }
    let { sample } = ruleSchedule(values, null, REFERENCE)
    assert.equal(sample?.day.replaceAll('\u00a0', ' '), '1. 8. 2026')
    assert.equal(sample?.marks.mesic, 'srpen')
    assert.equal(sample?.marks.rok, '2026')
  })
})

describe('scheduleValues', () => {
  it('takes a day the calendar has not for none, as an unfinished date field sends none', () => {
    let read = (startsOn: string) =>
      scheduleValues(new URLSearchParams({ period: 'monthly', startsOn })).startsOn
    assert.equal(read('2026-08-01'), '2026-08-01')
    assert.equal(read('2026-02-31'), '')
  })
})

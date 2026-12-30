import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import { AUTHOR, issued, REFERENCE, savedPlan } from '../../../data/test-data.server.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import type { LeftDraft } from '../../../domain/scheduled-act.ts'
import { draftReason, exhaustedText, leftDraftText, waitingAdvice } from './rule-banner-words.ts'
import { endText, itemsText, ruleFigures } from './rule-page-words.ts'
import { endConsequences } from './rule-question-words.ts'
import { ruleTag, waitingText } from './rule-row-words.ts'
import { ruleState } from './rule-state.ts'

const NOON = REFERENCE.toZonedDateTime(TIME_ZONE).toInstant()

function day(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

function plain(text: string | null | undefined): string {
  return (text ?? '').replaceAll('\u00a0', ' ')
}

async function anInvoice(overrides: Partial<Invoice> = {}): Promise<Invoice> {
  return { ...(await issued()).invoice, issueDate: day('2026-07-01'), ...overrides }
}

function left(invoice: Invoice, overrides: Partial<LeftDraft> = {}): LeftDraft {
  return { invoice, isAddressMissing: false, isWanted: false, signer: null, ...overrides }
}

const SIGNER = { name: 'Eliška Procházková', standing: 'outside' } as const

describe('ruleState', () => {
  let paused = { at: NOON, by: AUTHOR }
  let spent = {
    end: { count: 1, kind: 'after-count' as const },
    issued: 1,
    lastIssuedOn: day('2026-07-01'),
  }

  it('puts the end before an exhausted rule, and that before a pause', () => {
    let state = (overrides: Parameters<typeof savedPlan>[0]) =>
      ruleState(savedPlan(overrides), REFERENCE)
    assert.equal(state({}), 'running')
    assert.equal(state({ paused }), 'paused')
    assert.equal(state({ ...spent, paused }), 'exhausted')
    assert.equal(state({ ...spent, ended: paused, paused }), 'ended')
  })
})

describe('what a row says is waiting', () => {
  it('names one document and counts several', async () => {
    let invoice = await anInvoice()
    let say = (drafts: LeftDraft[], unsent: Invoice[]) => plain(waitingText({ drafts, unsent }))

    assert.equal(say([], []), '')
    assert.equal(say([], [invoice]), `Faktura ${invoice.number} čeká na odeslání.`)
    assert.equal(say([left(invoice)], []), 'Místo faktury z 1. 7. 2026 zůstal koncept.')
    assert.equal(
      say([left(invoice, { isWanted: true })], []),
      'Koncept z 1. 7. 2026 čeká na kontrolu.',
    )
    assert.match(say([left(invoice), left(invoice)], []), /^Místo faktur zůstaly 2 koncepty\./)
    assert.match(say([left(invoice)], [invoice]), /^1 koncept · 1 faktura k odeslání$/)
  })

  it('shows the tag of what waits only where the rule runs', async () => {
    let waiting = { drafts: [left(await anInvoice())], unsent: [] }
    assert.equal(ruleTag('running', waiting)?.label, 'K vystavení')
    assert.equal(
      ruleTag('running', { ...waiting, unsent: [await anInvoice()] })?.label,
      'K vyřízení',
    )
    assert.equal(ruleTag('running', { drafts: [], unsent: [] }), null)
    assert.equal(ruleTag('paused', waiting)?.label, 'Pozastaveno')
  })
})

describe('leftDraftText', () => {
  let base = {
    draft: { isAddressMissing: true, signer: null },
    isAdministrator: false,
    isSignerAppointed: true,
    missing: 'ulice',
    next: day('2026-08-15'),
  }

  it('sends the reader to the address first, and says what comes of leaving it', () => {
    let text = leftDraftText(base)
    assert.ok(text.isAddressToFill)
    assert.match(plain(text.sentences.join(' ')), /vznikne i 15\. 8\. 2026 jen koncept\.$/)
  })

  it('says of an address filled in since that it is whole', () => {
    let text = leftDraftText({ ...base, missing: null })
    assert.ok(!text.isAddressToFill)
    assert.equal(
      plain(text.sentences.join(' ')),
      'Adresa odběratele už je úplná. Vystavte fakturu z konceptu. Další termín je 15. 8. 2026.',
    )
  })

  it('sends only an administrator to change who signs', () => {
    let given = { ...base, draft: { isAddressMissing: false, signer: SIGNER }, missing: null }
    assert.ok(!leftDraftText(given).isSignerToChange)
    assert.ok(leftDraftText({ ...given, isAdministrator: true }).isSignerToChange)
    assert.ok(
      !leftDraftText({ ...given, isAdministrator: true, isSignerAppointed: false })
        .isSignerToChange,
    )
  })
})

describe('the bands over a rule', () => {
  it('say how it ran out', () => {
    let after = (count: number) => plain(exhaustedText({ end: { count, kind: 'after-count' } }))
    assert.match(after(1), /^Jediný termín už proběhl\. Pokud chcete pokračovat/)
    assert.match(after(2), /^Proběhly všechny 2 termíny\./)
    assert.match(after(6), /^Proběhlo všech 6 termínů\./)
  })

  it('say why each of several drafts waits', async () => {
    let invoice = await anInvoice()
    assert.equal(
      plain(draftReason(left(invoice, { isAddressMissing: true }))),
      'adresa odběratele nebyla úplná',
    )
    assert.equal(plain(draftReason(left(invoice, { isWanted: true }))), 'čeká na kontrolu')
  })

  it('tell what to do with one document or several', async () => {
    let invoice = await anInvoice()
    let advice = waitingAdvice({
      drafts: [left(invoice)],
      missing: null,
      next: day('2026-08-01'),
      plan: { outcome: 'issued' },
      unsent: [invoice],
    })
    assert.equal(
      plain(advice),
      'Koncept zkontrolujte a vystavte z něj fakturu, nebo ho smažte. Fakturu odešlete odběrateli. Příští faktura se vystaví 1. 8. 2026.',
    )
  })

  it('promises no invoice while the address is not whole', async () => {
    let invoice = await anInvoice()
    let say = (drafts: LeftDraft[], outcome: 'draft' | 'issued') =>
      plain(
        waitingAdvice({
          drafts,
          missing: 'obec a PSČ',
          next: day('2026-08-01'),
          plan: { outcome },
          unsent: [invoice, invoice],
        }),
      )

    assert.match(
      say([left(invoice), left(invoice)], 'issued'),
      / V adrese odběratele chybí obec a PSČ\. Bez úplné adresy vznikne i 1\. 8\. 2026 jen koncept\.$/,
    )
    assert.match(say([], 'issued'), / K vystavení faktury je potřeba úplná adresa odběratele\.$/)
    assert.match(say([left(invoice)], 'draft'), /Další koncept vznikne 1\. 8\. 2026\./)
  })
})

describe('the page of a rule', () => {
  it('counts the dates left to its end', () => {
    let figures = (overrides: Parameters<typeof savedPlan>[0]) => {
      let plan = savedPlan(overrides)
      return ruleFigures({
        customer: { rounding: 'none' },
        invoices: [],
        plan,
        state: ruleState(plan, REFERENCE),
        today: REFERENCE,
      })
    }
    let [next, , last] = figures({ end: { count: 12, kind: 'after-count' } })
    assert.equal(plain(next?.value), '1. 8. 2026')
    assert.equal(plain(last?.value), '1. 7. 2027')
    assert.equal(plain(last?.meta), 'Zbývá 12 z 12 termínů.')
    assert.equal(figures({})[2]?.label, 'Vystavené faktury')
  })

  it('names the end in dates, since a date may leave only a draft', () => {
    assert.equal(plain(endText({ count: 1, kind: 'after-count' })), 'Po 1 termínu')
    assert.equal(plain(endText({ count: 12, kind: 'after-count' })), 'Po 12 termínech')
  })

  it('explains the marks only where there is one', () => {
    let next = day('2026-08-01')
    let unmarked = savedPlan({
      items: savedPlan().items.map((item) => ({ ...item, description: 'Nájem' })),
    })
    assert.match(plain(itemsText(savedPlan(), next)), /Místo značek už vidíte údaje/)
    assert.doesNotMatch(plain(itemsText(unmarked, next)), /značek/)
    assert.equal(itemsText(unmarked, null), null)
  })
})

describe('endConsequences', () => {
  let ask = (overrides: Parameters<typeof savedPlan>[0], drafts: Invoice[] = []) => {
    let plan = savedPlan(overrides)
    return endConsequences({
      drafts,
      plan,
      state: ruleState(plan, REFERENCE),
      today: REFERENCE,
    }).map(plain)
  }

  it('says what does not come, and that the drafts stay', async () => {
    let [first, rest] = ask({ end: { count: 6, kind: 'after-count' } }, [await anInvoice()])
    assert.match(first ?? '', /^Podle tohoto pravidla už nevzniknou žádné další faktury/)
    assert.match(first ?? '', /Znovu ho nepůjde zapnout\.$/)
    assert.equal(
      rest,
      'Odpadne zbývajících 6 termínů. Nejbližší měl být 1. 8. 2026. Koncept z 1. 7. 2026 zůstane zachovaný.',
    )
  })

  it('names the last date alone, and promises none to a paused rule', () => {
    let [first] = ask({ end: { count: 1, kind: 'after-count' } })
    assert.match(first ?? '', /^Příští faktura plánovaná na 1\. 8\. 2026 už nevznikne\./)
    assert.equal(ask({ paused: { at: NOON, by: AUTHOR } }).length, 1)
  })
})

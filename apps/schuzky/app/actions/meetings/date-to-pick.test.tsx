import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import type { DateToPick as DateToPickFacts } from '../../domain/dates-to-pick.ts'
import type { NamedPerson } from '../../domain/votes.ts'
import { DateToPick } from './date-to-pick.tsx'
import { plain } from './meeting-steps.server.ts'

const PEOPLE: NamedPerson[] = [
  'Jana Svobodová',
  'Karel Černý',
  'Tomáš Beneš',
  'Zdeněk Redl',
  'Petra Dvořáková',
].map((name) => ({ isAddress: false, name }))

const date: DateToPickFacts = {
  column: {
    chosenLabel: null,
    hasBegun: false,
    isLeading: false,
    maybe: 0,
    no: 0,
    slotId: 's1',
    startsAt: Temporal.PlainDateTime.from('2027-01-12T18:00'),
    yes: 3,
  },
  maybe: [],
  no: [],
  unvoted: 0,
  withoutVote: [],
}

async function drawn(changes: Partial<DateToPickFacts>): Promise<string> {
  let html = await renderToString(
    <DateToPick date={{ ...date, ...changes }} durationMinutes={60} meetingKey="k7m2x9qa" />,
  )
  return plain(html.replaceAll(/<style[\s\S]*?<\/style>/g, ''))
}

function textOf(html: string): string {
  return html.replaceAll(/<[^>]*>/g, '')
}

describe('DateToPick (40b)', () => {
  it('writes up to four names out', async () => {
    let html = await drawn({ maybe: PEOPLE.slice(4), no: PEOPLE.slice(0, 4) })
    assert.doesNotMatch(html, /<details/)
    assert.match(
      textOf(html),
      /Nemůžu: Jana Svobodová, Karel Černý, Tomáš Beneš a Zdeněk Redl.*Když to bude nutné: Petra Dvořáková/,
    )
  })

  it('folds every name under Komu se nehodí once one choice has more, shut at first', async () => {
    let html = await drawn({ maybe: PEOPLE.slice(0, 1), no: PEOPLE })
    let [before, folded] = html.split('<details')
    assert.match(folded ?? '', /^(?! open)[^>]*>/)
    assert.match(textOf(`<i${folded}`), /Komu se nehodí.*Nemůžu: .*Když to bude nutné: Jana/)
    assert.doesNotMatch(textOf(before ?? ''), /Jana/)
  })

  it('names apart who has said nothing of a date added later', async () => {
    let few = await drawn({ withoutVote: PEOPLE.slice(0, 2) })
    assert.match(textOf(few), /Bez hlasu u tohoto termínu: Jana Svobodová a Karel Černý/)
    let many = textOf(await drawn({ withoutVote: PEOPLE }))
    assert.match(many, /Bez hlasu u tohoto termínu: 5 lidí/)
    assert.doesNotMatch(many, /Komu se nehodí/)
  })

  it('draws the bar for the eye alone, with nothing for a choice nobody made', async () => {
    let html = await drawn({ unvoted: 2 })
    assert.match(html, /<div aria-hidden="true"[^>]*><span data-part="yes"/)
    assert.match(html, /data-part="unvoted"/)
    assert.doesNotMatch(html, /data-part="(maybe|no)"/)
    assert.match(textOf(html), /3 Můžu\s*0 Když to bude nutné\s*0 Nemůžu/)
  })

  it('says už začal in place of Vybrat, and tags every leading date', async () => {
    let begun = await drawn({ column: { ...date.column, hasBegun: true } })
    assert.doesNotMatch(begun, /<a /)
    assert.match(textOf(begun), /už začal/)
    let leading = await drawn({ column: { ...date.column, isLeading: true } })
    assert.match(leading, /data-variant="solid"[^>]*>Vybrat</)
    assert.match(leading, /aria-label="Vybrat úterý 12\. ledna, 18:00–19:00"/)
    assert.match(textOf(leading), /Nejvíc Můžu/)
  })
})

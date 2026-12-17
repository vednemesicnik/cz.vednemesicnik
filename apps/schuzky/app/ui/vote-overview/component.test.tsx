import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import type { OverviewColumn, OverviewRow } from '../../domain/votes.ts'
import { VoteOverview } from './component.tsx'

const column: OverviewColumn = {
  chosenLabel: null,
  hasBegun: false,
  isLeading: true,
  maybe: 0,
  no: 0,
  slotId: '1',
  startsAt: Temporal.PlainDateTime.from('2027-01-21T18:00'),
  yes: 1,
}

const rows: OverviewRow[] = [
  {
    cells: [{ label: 'Můžu', slotId: '1', tone: 'yes' }],
    inviteeId: '1',
    isAddress: false,
    isRemovable: false,
    isViewer: true,
    name: 'Marie Horáková',
    note: 'vy · organizátor',
  },
  {
    cells: [{ label: 'bez hlasu', slotId: '1', tone: 'unknown' }],
    inviteeId: '2',
    isAddress: false,
    isRemovable: true,
    isViewer: false,
    name: 'Ondřej Černý',
    note: 'bez účtu · přes odkaz · bez hlasu',
  },
]

/** The organiser's overview of one date, with a row that came through the open link. */
function drawn(): Promise<string> {
  return renderToString(
    <VoteOverview
      caption="Hlasy"
      columns={[column]}
      durationMinutes={30}
      meetingKey="k7m2x9qa"
      pickHref={(slotId) => `/m/k7m2x9qa/confirm/${slotId}`}
      rows={rows}
    />,
  )
}

/** The class of the first element the pattern finds, captured as its one group. */
function classOf(html: string, pattern: RegExp): string {
  let found = html.match(pattern)?.[1]
  assert.ok(found, `no element matches ${pattern}`)
  return found
}

/** The rules of a class: its own, and those it takes under the phone's media query. */
function rulesOf(html: string, className: string): { phone: string; wide: string } {
  let style = html.match(new RegExp(`<style data-rmx-style="${className}">([^<]*)</style>`))?.[1]
  assert.ok(style, `no style for ${className}`)
  let [wide, phone = ''] = style.split('@media (max-width: 767.98px)')
  return { phone, wide }
}

describe('VoteOverview', () => {
  it('keeps the names 240 px and every date 132 px from 768 px', async () => {
    let html = await drawn()
    let names = rulesOf(html, classOf(html, /<th scope="row" class="([^"]+)">/))
    let date = rulesOf(html, classOf(html, /<th[^>]*scope="col" class="([^"]+)"><span/))
    let cell = rulesOf(html, classOf(html, /<td[^>]*class="([^"]+)"><span[^>]*><span data-tone/))
    assert.match(names.wide, /min-width: 240px;\s*[\s\S]*width: 240px;/)
    assert.match(date.wide, /min-width: 132px;\s*width: 132px;/)
    assert.match(cell.wide, /min-width: 132px;\s*width: 132px;/)
  })

  it('narrows the names to 136 px and every date to 116 px on a phone', async () => {
    let html = await drawn()
    let names = rulesOf(html, classOf(html, /<th scope="row" class="([^"]+)">/))
    let date = rulesOf(html, classOf(html, /<th[^>]*scope="col" class="([^"]+)"><span/))
    let cell = rulesOf(html, classOf(html, /<td[^>]*class="([^"]+)"><span[^>]*><span data-tone/))
    assert.match(names.phone, /min-width: 136px;\s*width: 136px;/)
    assert.match(date.phone, /min-width: 116px;\s*width: 116px;/)
    assert.match(cell.phone, /min-width: 116px;\s*width: 116px;/)
  })

  it('drops the avatar on a phone', async () => {
    let html = await drawn()
    let slot = rulesOf(html, classOf(html, /<span class="([^"]+)"><span aria-hidden="true"/))
    assert.doesNotMatch(slot.wide, /display: none/)
    assert.match(slot.phone, /display: none;/)
  })

  it('puts ⋯ on its own line under the name on a phone', async () => {
    let html = await drawn()
    let person = rulesOf(
      html,
      classOf(html, /<th scope="row" class="[^"]+"><span class="([^"]+)">/),
    )
    let text = rulesOf(html, classOf(html, /<\/span><\/span><span class="([^"]+)">Ondřej Černý/))
    assert.match(person.phone, /flex-wrap: wrap;/)
    assert.match(text.phone, /flex-basis: 100%;/)
    assert.match(html, /aria-label="Další akce Ondřej Černý"/)
  })
})

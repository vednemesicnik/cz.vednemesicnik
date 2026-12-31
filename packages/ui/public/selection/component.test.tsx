import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SelectionBarClear } from '../selection-bar-clear/component.tsx'
import { SelectionBarCount } from '../selection-bar-count/component.tsx'
import { SelectionBarSeparator } from '../selection-bar-separator/component.tsx'
import { SelectionBarSum } from '../selection-bar-sum/component.tsx'
import { SelectionBar } from '../selection-bar/component.tsx'
import { SelectionCheck } from '../selection-check/component.tsx'
import { SelectionFilters } from '../selection-filters/component.tsx'
import { SelectionStatus } from '../selection-status/component.tsx'
import { Selection } from './component.tsx'

function drawn() {
  return renderToString(
    <Selection>
      <SelectionFilters>Všechny</SelectionFilters>
      <SelectionBar>
        <SelectionBarCount>Vybrány 2 faktury</SelectionBarCount>
        <SelectionBarSum>116 400,00 Kč</SelectionBarSum>
        <SelectionBarSeparator />
        <SelectionBarClear form="bulk" />
      </SelectionBar>
      <SelectionStatus>Vybrány 2 faktury</SelectionStatus>
      <SelectionCheck form="bulk" label="Vybrat fakturu 20260014" name="selected" value="14" />
    </Selection>,
  )
}

const PICKED = '\\[data-selection\\]:has\\(\\[data-selection-check\\]:checked\\) &'

describe('Selection', () => {
  it('puts the bar in the place of the filters once a row is picked, in the row they share', async () => {
    let html = await drawn()
    assert.match(html, /<div data-selection="" /)
    assert.match(html, new RegExp(`${PICKED} \\{\\s*visibility: hidden`))
    assert.match(html, new RegExp(`display: none;[^{]*${PICKED} \\{\\s*display: flex`, 's'))
    assert.match(html, /min-height: 42px/)
    assert.equal(html.match(/grid-area: 1 \/ 1/g)?.length, 2)
  })

  it('names the box of a row and hands it to the form of the actions', async () => {
    let html = await drawn()
    assert.match(
      html,
      /<label class="rmxc-[^"]+"><input (?=[^>]*aria-label="Vybrat fakturu 20260014")(?=[^>]*data-selection-check="")(?=[^>]*form="bulk")(?=[^>]*name="selected")(?=[^>]*type="checkbox")(?=[^>]*value="14")/,
    )
  })

  it('says how many rows are picked and clears them by a reset of the form', async () => {
    let html = await drawn()
    assert.match(html, /<span class="rmxc-[^"]+">Vybrány 2 faktury<\/span>/)
    /* After the bar, which is not in the page for a screen reader until a row is picked. */
    assert.match(
      html,
      /Zrušit výběr<\/button><\/span><\/div><span role="status" class="vdm-sr-only">Vybrány 2 faktury</,
    )
    assert.match(html, /<span aria-hidden="true">· <\/span>116 400,00 Kč<\/span>/)
    assert.match(html, /<span aria-hidden="true" class="rmxc-[^"]+"><\/span>/)
    assert.match(
      html,
      /<button (?=[^>]*data-size="sm")(?=[^>]*data-variant="ghost")(?=[^>]*form="bulk")(?=[^>]*type="reset")[^>]*>Zrušit výběr<\/button>/,
    )
  })
})

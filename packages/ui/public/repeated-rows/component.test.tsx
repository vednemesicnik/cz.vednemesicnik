import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Button } from '../button/component.tsx'
import { FieldInput } from '../field-input/component.tsx'
import { Field } from '../field/component.tsx'
import { RepeatedRowFact } from '../repeated-row-fact/component.tsx'
import { RepeatedRowMore } from '../repeated-row-more/component.tsx'
import { RepeatedRowRemove } from '../repeated-row-remove/component.tsx'
import { RepeatedRowName } from '../repeated-row-name/component.tsx'
import { RepeatedRowWide } from '../repeated-row-wide/component.tsx'
import { RepeatedRow } from '../repeated-row/component.tsx'
import { RepeatedRowsColumns } from '../repeated-rows-columns/component.tsx'
import { RepeatedRowsGrid } from '../repeated-rows-grid/component.tsx'
import { RepeatedRows } from './component.tsx'

describe('RepeatedRows', () => {
  it('draws every row on the tracks of the grid, under the names of the columns', async () => {
    let html = await renderToString(
      <RepeatedRows>
        <RepeatedRowsGrid columns="176px minmax(0, 1fr)" narrowColumns="minmax(0, 1fr)">
          <RepeatedRowsColumns>
            <span>Den</span>
            <RepeatedRowFact>Odhad</RepeatedRowFact>
          </RepeatedRowsColumns>
          <RepeatedRow>
            <Field id="day-1">
              <FieldInput aria-label="Den 1. termínu" name="day" />
            </Field>
            <RepeatedRowFact id="fact-1">6 volno</RepeatedRowFact>
            <RepeatedRowMore>Obsazeno: Eva Králová</RepeatedRowMore>
            <RepeatedRowRemove label="Odebrat 1. termín" />
          </RepeatedRow>
        </RepeatedRowsGrid>
        <Button size="sm" variant="outline">
          Přidat termín
        </Button>
      </RepeatedRows>,
    )
    assert.match(html, /<div data-repeated-rows="" class="rmxc-/)
    let grid = html.match(/<div data-repeated-rows-grid=""[^>]*>/)?.[0] ?? ''
    assert.match(grid, /--repeated-rows-columns: ?176px minmax\(0, 1fr\)/)
    assert.match(grid, /--repeated-rows-columns-narrow: ?minmax\(0, 1fr\)/)
    assert.match(html, /<div aria-hidden="true" data-repeated-rows-columns=""/)
    assert.match(html, /<div data-repeated-row="" class="[^"]+"><div data-rmx-key="day-1"/)
    assert.match(html, /<div id="fact-1" data-repeated-row-fact=""[^>]*>6 volno</)
    assert.match(html, /<div data-repeated-row-more=""[^>]*>Obsazeno/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('gives a long text the whole width of a narrow list, where the fields carry the names', async () => {
    let html = await renderToString(
      <RepeatedRows isNamed>
        <RepeatedRowsGrid columns="minmax(0, 1fr) 88px" narrowColumns="minmax(0, 1fr)">
          <RepeatedRowsColumns>
            <span>Popis</span>
          </RepeatedRowsColumns>
          <RepeatedRow>
            <RepeatedRowWide>
              <Field id="item-1">
                <RepeatedRowName>Popis</RepeatedRowName>
                <FieldInput aria-label="Popis 1. předmětu" name="description" />
              </Field>
            </RepeatedRowWide>
          </RepeatedRow>
        </RepeatedRowsGrid>
      </RepeatedRows>,
    )
    assert.match(html, /<div data-named="" data-repeated-rows=""/)
    assert.match(html, /<div data-repeated-row-wide="" class="[^"]+"><div data-rmx-key="item-1"/)
    assert.match(
      html,
      /<label aria-hidden="true" data-repeated-row-name="" for="item-1" class="[^"]+">Popis</,
    )
  })

  it('names the cross by the row it takes away, and never sends the form with it', async () => {
    let html = await renderToString(<RepeatedRowRemove label="Odebrat 2. termín" />)
    assert.match(html, /<button(?=[^>]*aria-label="Odebrat 2\. termín")(?=[^>]*type="button")/)
    assert.match(html, /<button(?=[^>]*data-repeated-row-remove="")(?=[^>]*data-variant="ghost")/)
  })

  it('marks what is there for a script only', async () => {
    let html = await renderToString(
      <RepeatedRows needsScript>
        <RepeatedRowFact needsScript />
        <RepeatedRowFact />
      </RepeatedRows>,
    )
    assert.match(html, /<div data-needs-script="" data-repeated-rows=""/)
    assert.equal(html.match(/data-needs-script="" data-repeated-row-fact=""/g)?.length, 1)
  })
})

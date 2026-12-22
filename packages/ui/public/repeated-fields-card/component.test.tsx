import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RepeatedFieldHead } from '../repeated-field-head/component.tsx'
import { RepeatedFieldsCardTitle } from '../repeated-fields-card-title/component.tsx'
import { RepeatedFieldsCard } from './component.tsx'

describe('RepeatedFieldsCard', () => {
  it('is a group named by its title, each card by its own', async () => {
    let html = await renderToString(
      <>
        <RepeatedFieldsCard>
          <RepeatedFieldHead>
            <RepeatedFieldsCardTitle>Autor 1</RepeatedFieldsCardTitle>
          </RepeatedFieldHead>
        </RepeatedFieldsCard>
        <RepeatedFieldsCard>
          <RepeatedFieldsCardTitle>Autor 2</RepeatedFieldsCardTitle>
        </RepeatedFieldsCard>
      </>,
    )
    let names = [...html.matchAll(/<div aria-labelledby="([^"]+)"[^>]* role="group"/g)]
    let titles = [...html.matchAll(/<span data-repeated-fields-card-title="" id="([^"]+)"/g)]
    assert.equal(names.length, 2)
    assert.deepEqual(
      titles.map((title) => title[1]),
      names.map((name) => name[1]),
    )
    assert.notEqual(names[0]?.[1], names[1]?.[1])
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('takes the id a page focuses the title by', async () => {
    let html = await renderToString(
      <RepeatedFieldsCard titleId="artwork-3-title">
        <RepeatedFieldsCardTitle tabIndex={-1}>Dílo 3</RepeatedFieldsCardTitle>
      </RepeatedFieldsCard>,
    )
    assert.match(html, /<div aria-labelledby="artwork-3-title" data-repeated-fields-card=""/)
    assert.match(html, /<span tabindex="-1"[^>]* id="artwork-3-title"/i)
  })
})

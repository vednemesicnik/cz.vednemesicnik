import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FieldGroupLegend } from '../field-group-legend/component.tsx'
import { FieldGroup } from './component.tsx'

describe('FieldGroup', () => {
  it('draws a fieldset described by its hint, then its error', async () => {
    let html = await renderToString(
      <FieldGroup error="Vyberte jednu." hint="Podle toho, co děláte." id="kind" tabIndex={-1}>
        <FieldGroupLegend>Druh</FieldGroupLegend>
      </FieldGroup>,
    )
    let notes = /aria-describedby="(field-group-[^"]+-hint) (field-group-[^"]+-error)"/.exec(html)
    assert.ok(notes)
    assert.match(
      html,
      /<fieldset id="kind" tabindex="-1" aria-describedby="[^"]+" data-field-group=""/,
    )
    assert.match(html, new RegExp(`<span data-field-hint="" id="${notes[1]}"`))
    assert.match(html, new RegExp(`<span data-field-error="" id="${notes[2]}"`))
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('has no description without notes', async () => {
    let html = await renderToString(
      <FieldGroup>
        <FieldGroupLegend>Druh</FieldGroupLegend>
      </FieldGroup>,
    )
    assert.doesNotMatch(html, /aria-describedby/)
    assert.doesNotMatch(html, /data-field-(hint|error)/)
  })

  it('draws the ring of a focused group on its legend', async () => {
    let html = await renderToString(
      <FieldGroup tabIndex={-1}>
        <FieldGroupLegend>Druh</FieldGroupLegend>
      </FieldGroup>,
    )
    assert.match(html, /&:focus-visible \{[^}]*outline: none/)
    assert.match(
      html,
      /\[data-field-group\]:focus-visible > & \{[^}]*box-shadow: var\(--focus-shadow\)/,
    )
  })
})

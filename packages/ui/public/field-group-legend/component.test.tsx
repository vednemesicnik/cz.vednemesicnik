import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FieldGroup } from '../field-group/component.tsx'
import { FieldGroupLegend } from './component.tsx'

describe('FieldGroupLegend', () => {
  it('stands first in the fieldset with its mark, the hint and the error under it', async () => {
    let html = await renderToString(
      <FieldGroup error="Vyberte jednu." hint="Nápověda" isRequired>
        <FieldGroupLegend>Druh</FieldGroupLegend>
        <p>Volby</p>
      </FieldGroup>,
    )
    assert.match(
      html,
      /<fieldset[^>]*><legend data-field-group-legend="" class="rmxc-[^" ]+">Druh <span aria-hidden="true" data-field-required="">\*<\/span><\/legend><span data-field-hint=""[^>]*>Nápověda<\/span><span data-field-error=""[^>]*><svg aria-hidden="true"[^>]*>.*?<\/svg><span>Vyberte jednu\.<\/span><\/span><p>Volby<\/p><\/fieldset>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks an optional group in words', async () => {
    let html = await renderToString(
      <FieldGroup isOptional>
        <FieldGroupLegend>Autoři</FieldGroupLegend>
      </FieldGroup>,
    )
    assert.match(html, />Autoři <span data-field-optional=""[^>]*>\(nepovinné\)<\/span><\/legend>/)
  })

  it('passes the attributes of a `<legend>` and a `mix` through', async () => {
    let html = await renderToString(
      <FieldGroup>
        <FieldGroupLegend data-kind="kind" mix={css({ marginTop: '4px' })}>
          Druh
        </FieldGroupLegend>
      </FieldGroup>,
    )
    assert.match(
      html,
      /<legend data-kind="kind" data-field-group-legend="" class="rmxc-[^" ]+ rmxc-[^" ]+">/,
    )
  })
})

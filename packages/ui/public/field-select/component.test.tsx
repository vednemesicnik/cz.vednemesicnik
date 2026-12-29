import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Field } from '../field/component.tsx'
import { FieldSelect } from './component.tsx'

describe('FieldSelect', () => {
  it('draws a native select with the field’s id and its options', async () => {
    let html = await renderToString(
      <Field id="section">
        <FieldSelect name="section">
          <option value="1">Redakce</option>
          <option value="everyone">Pro všechny</option>
        </FieldSelect>
      </Field>,
    )
    assert.match(html, /<select name="section" id="section" class="rmxc-[^" ]+">/)
    assert.match(html, /<div data-field-select="" class="[^"]+"><select/)
    assert.match(html, /<\/select><svg aria-hidden="true"/)
    assert.match(html, /<option value="everyone">Pro všechny<\/option>/)
    assert.doesNotMatch(html, /aria-invalid/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('is invalid, for the browser and the style, while the field has an error', async () => {
    let html = await renderToString(
      <Field error="Vyberte jinou sekci." id="section">
        <FieldSelect name="section" />
      </Field>,
    )
    assert.match(html, /aria-describedby="section-error" aria-invalid="true" data-invalid=""/)
  })
})

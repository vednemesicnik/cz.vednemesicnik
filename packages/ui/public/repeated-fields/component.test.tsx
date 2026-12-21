import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Button } from '../button/component.tsx'
import { FieldInput } from '../field-input/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { Field } from '../field/component.tsx'
import { RepeatedFieldHead } from '../repeated-field-head/component.tsx'
import { RepeatedFieldsLimit } from '../repeated-fields-limit/component.tsx'
import { RepeatedFields } from './component.tsx'

describe('RepeatedFields', () => {
  it("draws an item's label beside its button, and the label still names the input", async () => {
    let html = await renderToString(
      <RepeatedFields>
        <Field id="account-1">
          <RepeatedFieldHead>
            <FieldLabel>Číslo účtu 1</FieldLabel>
            <Button size="sm" variant="ghost">
              Odebrat
            </Button>
          </RepeatedFieldHead>
          <FieldInput name="account" />
        </Field>
        <Button size="sm" variant="outline">
          Přidat účet
        </Button>
      </RepeatedFields>,
    )
    assert.match(html, /<div data-repeated-fields="" class="rmxc-/)
    assert.match(
      html,
      /<div data-repeated-field-head="" class="[^"]+"><label data-field-label="" for="account-1"/,
    )
    assert.match(html, /<input[^>]* id="account-1"/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws the limit as a hint and passes attributes through', async () => {
    let html = await renderToString(
      <RepeatedFields id="accounts">
        <RepeatedFieldsLimit>Víc jich být nemůže.</RepeatedFieldsLimit>
      </RepeatedFields>,
    )
    assert.match(html, /<div id="accounts" data-repeated-fields=""/)
    assert.match(html, /<span data-repeated-fields-limit="" class="[^"]+">Víc jich být nemůže\./)
  })
})

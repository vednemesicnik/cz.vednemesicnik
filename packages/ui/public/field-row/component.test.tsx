import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Button } from '../button/component.tsx'
import { FieldInput } from '../field-input/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { FieldRowEnd } from '../field-row-end/component.tsx'
import { Field } from '../field/component.tsx'
import { FieldRow } from './component.tsx'

describe('FieldRow', () => {
  it('marks itself for the field, which lays its lines into the row', async () => {
    let html = await renderToString(
      <FieldRow>
        <Field hint="Jen adresa na doméně.">
          <FieldLabel>Adresa</FieldLabel>
          <FieldInput name="email" type="email" />
        </Field>
        <FieldRowEnd>
          <Button type="submit">Přidat</Button>
        </FieldRowEnd>
      </FieldRow>,
    )
    assert.match(html, /<div data-field-row="" class="rmxc-[^"]+"><div data-field=""/)
    assert.match(html, /\[data-field-row\] > &/)
  })
})

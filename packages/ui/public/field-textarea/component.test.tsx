import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Field } from '../field/component.tsx'
import { FieldTextarea } from './component.tsx'

describe('FieldTextarea', () => {
  it('draws a textarea paired with its field', async () => {
    let html = await renderToString(
      <Field hint="Napište proč." id="message" isOptional>
        <FieldTextarea name="message" rows={4} />
      </Field>,
    )
    assert.match(
      html,
      /<textarea name="message" rows="4" aria-describedby="message-hint" id="message" class="rmxc-[^" ]+"><\/textarea>/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*resize: vertical/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('is invalid, required and locked as its field and its form say', async () => {
    let html = await renderToString(
      <Field error="Chyba" id="reason" isRequired>
        <FieldTextarea isLocked name="reason" />
      </Field>,
    )
    assert.match(
      html,
      /aria-describedby="reason-error" aria-invalid="true" data-invalid="" data-locked="" id="reason" readonly required/,
    )
  })
})

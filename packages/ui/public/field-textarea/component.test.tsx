import * as assert from 'remix/assert'
import type { Handle } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Field } from '../field/component.tsx'
import { FieldTextarea, type FieldTextareaProps } from './component.tsx'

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
      /aria-describedby="reason-error" aria-invalid="true" data-invalid="" data-locked="" readonly id="reason" required/,
    )
  })

  it('names no lock it does not hold, so a redraw keeps the one its form’s wait put there', () => {
    let field = { controlId: 'answer', isInvalid: false, isRequired: false }
    let handle = { context: { get: () => field }, props: { name: 'answer' } }
    let { props } = FieldTextarea(handle as unknown as Handle<FieldTextareaProps>)()
    assert.equal('data-locked' in props, false)
    assert.equal('readOnly' in props, false)
  })
})

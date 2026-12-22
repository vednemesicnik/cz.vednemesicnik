import * as assert from 'remix/assert'
import type { Handle } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Field } from '../field/component.tsx'
import { FieldInput, type FieldInputProps } from './component.tsx'

describe('FieldInput', () => {
  it('draws a text input with its own style and the field’s id', async () => {
    let html = await renderToString(
      <Field id="name">
        <FieldInput autocomplete="given-name" name="name" />
      </Field>,
    )
    assert.match(
      html,
      /<input autocomplete="given-name" name="name" id="name" type="text" class="rmxc-[^" ]+" \/>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('is required where the field asks for the asterisk', async () => {
    let html = await renderToString(
      <Field id="email" isRequired>
        <FieldInput name="email" type="email" />
      </Field>,
    )
    assert.match(html, /<input name="email" id="email" required type="email"/)
  })

  it('is invalid, for the browser and the style, while the field has an error', async () => {
    let html = await renderToString(
      <Field error="Chyba" id="email">
        <FieldInput name="email" />
      </Field>,
    )
    assert.match(html, /aria-describedby="email-error" aria-invalid="true" data-invalid=""/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[data-invalid\]/)
  })

  it('is read-only in the locked look while its form waits', async () => {
    let html = await renderToString(
      <Field id="answer">
        <FieldInput isLocked name="answer" />
      </Field>,
    )
    assert.match(html, /data-locked="" readonly id="answer"/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[data-locked\][^<]*cursor: not-allowed/)
  })

  it('draws a code copied by hand in a fixed-width face', async () => {
    let html = await renderToString(
      <Field id="code">
        <FieldInput isCode name="code" />
      </Field>,
    )
    assert.match(html, /<input name="code" data-code="" id="code"/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&\[data-code\][^<]*font-family: ui-monospace/,
    )
  })

  it('names no lock it does not hold, so a redraw keeps the one its form’s wait put there', () => {
    let field = { controlId: 'answer', isInvalid: false, isRequired: false }
    let handle = { context: { get: () => field }, props: { name: 'answer' } }
    let { props } = FieldInput(handle as unknown as Handle<FieldInputProps>)()
    assert.equal('data-locked' in props, false)
    assert.equal('readOnly' in props, false)
  })
})

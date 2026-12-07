import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Field } from '../field/component.tsx'
import { FieldLabel } from './component.tsx'

describe('FieldLabel', () => {
  it('names the field’s control', async () => {
    let html = await renderToString(
      <Field id="name">
        <FieldLabel>Jméno</FieldLabel>
      </Field>,
    )
    assert.match(html, /<label data-field-label="" for="name" class="rmxc-[^" ]+">Jméno<\/label>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks a required field with an asterisk a screen reader does not read', async () => {
    let html = await renderToString(
      <Field id="name" isRequired>
        <FieldLabel>Jméno</FieldLabel>
      </Field>,
    )
    assert.match(html, />Jméno <span aria-hidden="true" data-field-required="">\*<\/span><\/label>/)
  })

  it('marks an optional field in words', async () => {
    let html = await renderToString(
      <Field id="note" isOptional>
        <FieldLabel>Zpráva</FieldLabel>
      </Field>,
    )
    assert.match(
      html,
      />Zpráva <span data-field-optional="" class="rmxc-[^" ]+">\(nepovinné\)<\/span><\/label>/,
    )
  })

  it('passes the attributes of a `<label>` and a `mix` through', async () => {
    let html = await renderToString(
      <Field id="name">
        <FieldLabel data-kind="name" mix={css({ marginTop: '4px' })}>
          Jméno
        </FieldLabel>
      </Field>,
    )
    assert.match(
      html,
      /<label data-kind="name" data-field-label="" for="name" class="rmxc-[^" ]+ rmxc-[^" ]+">/,
    )
  })
})

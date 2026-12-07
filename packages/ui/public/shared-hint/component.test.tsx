import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FieldInput } from '../field-input/component.tsx'
import { Field } from '../field/component.tsx'
import { SharedHint } from './component.tsx'

describe('SharedHint', () => {
  it('writes the hint once under its fields and describes each of them by it', async () => {
    let html = await renderToString(
      <SharedHint hint="Jak vás známe ve škole.">
        <Field id="first-name">
          <FieldInput name="firstName" />
        </Field>
        <Field error="Chybí." id="last-name">
          <FieldInput name="lastName" />
        </Field>
      </SharedHint>,
    )
    let hintId =
      /<span data-field-hint="" id="(shared-hint-[^"]+)"[^>]*>Jak vás známe ve škole\.<\/span><\/div>$/.exec(
        html,
      )?.[1]
    assert.ok(hintId)
    assert.match(html, new RegExp(`id="first-name"`))
    assert.match(html, new RegExp(`aria-describedby="${hintId}" id="first-name"`))
    assert.match(html, new RegExp(`aria-describedby="last-name-error ${hintId}"`))
    assert.match(html, /<div data-shared-hint=""/)
    assert.doesNotMatch(html, /<fieldset/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<div>` and a `mix` through', async () => {
    let html = await renderToString(
      <SharedHint data-kind="names" hint="Nápověda" mix={css({ marginTop: '4px' })} />,
    )
    assert.match(
      html,
      /<div data-kind="names" data-shared-hint="" class="rmxc-[^" ]+ rmxc-[^" ]+">/,
    )
  })
})

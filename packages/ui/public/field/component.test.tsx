import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FieldInput } from '../field-input/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { Field } from './component.tsx'

describe('Field', () => {
  it('pairs the label and the control by its own id', async () => {
    let html = await renderToString(
      <Field>
        <FieldLabel>E-mail</FieldLabel>
        <FieldInput name="email" />
      </Field>,
    )
    let id = /<input[^>]* id="(field-[^"]+)"/.exec(html)?.[1]
    assert.ok(id)
    assert.match(html, new RegExp(`<label data-field-label="" for="${id}"`))
    assert.doesNotMatch(html, /aria-describedby/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('takes the caller’s key as the control’s id', async () => {
    let html = await renderToString(
      <Field id="author-2-email">
        <FieldLabel>E-mail</FieldLabel>
        <FieldInput name="email" />
      </Field>,
    )
    assert.match(html, /for="author-2-email"/)
    assert.match(html, /<input[^>]* id="author-2-email"/)
  })

  it('is matched by the caller’s key when the page is updated in place, never by its own id', async () => {
    let keyed = await renderToString(
      <Field id="email">
        <FieldInput name="email" />
      </Field>,
    )
    assert.match(keyed, /<div data-rmx-key="email" data-field=""/)
    let unkeyed = await renderToString(
      <Field>
        <FieldInput name="email" />
      </Field>,
    )
    assert.doesNotMatch(unkeyed, /data-rmx-key/)
  })

  it('describes the control by something else on the page too, after its own lines', async () => {
    let html = await renderToString(
      <Field describedBy="count" hint="Nápověda" id="day">
        <FieldInput aria-label="Den" />
      </Field>,
    )
    assert.match(html, /aria-describedby="day-hint count"/)
    assert.doesNotMatch(html, /describedBy/)
  })

  it('writes the error, then the hint, and describes the control by both in that order', async () => {
    let html = await renderToString(
      <Field error="Zadejte e-mail." hint="Pošleme na něj kód." id="email">
        <FieldLabel>E-mail</FieldLabel>
        <FieldInput name="email" />
      </Field>,
    )
    assert.match(html, /aria-describedby="email-error email-hint"/)
    assert.match(
      html,
      /<span data-field-error="" id="email-error"[^>]*><svg aria-hidden="true"[^>]*>.*?<\/svg><span>Zadejte e-mail\.<\/span><\/span><span data-field-hint="" id="email-hint"[^>]*>Pošleme na něj kód\.<\/span><\/div>$/,
    )
  })

  it('hides a server’s error while the page says it could not be reached', async () => {
    let html = await renderToString(
      <Field error="Chyba" id="email" isErrorReplacedByNoAnswer>
        <FieldInput name="email" />
      </Field>,
    )
    assert.match(html, /<span data-field-error="" data-replaced-by-no-answer="" id="email-error"/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*:root:has\(\[data-no-answer\]\) &\[data-replaced-by-no-answer\][^<]*display: none/,
    )
  })

  it('keeps an error the browser found while the page says a send got no answer', async () => {
    let html = await renderToString(
      <Field error="Chyba" id="source">
        <FieldInput name="source" />
      </Field>,
    )
    assert.match(html, /<span data-field-error="" id="source-error"/)
  })

  it('passes the attributes of a `<div>` and a `mix` through', async () => {
    let html = await renderToString(<Field data-kind="access" />)
    assert.match(html, /<\/head><div data-kind="access" data-field="" class="rmxc-[^" ]+"><\/div>$/)
  })
})

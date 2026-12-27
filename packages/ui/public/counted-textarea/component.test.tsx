import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CountedTextarea } from './component.tsx'

describe('CountedTextarea', () => {
  it('draws an optional field with its text, its count and no `maxlength`', async () => {
    let html = await renderToString(
      <CountedTextarea
        defaultValue="Zaplaceno."
        hint="Co z úkolu vzešlo."
        isOptional
        label="Výsledek"
        limit={1000}
        name="result"
        rows={5}
      />,
    )
    assert.match(html, /data-field-optional/)
    assert.match(html, /<textarea (?=[^>]*name="result")(?=[^>]*rows="5")[^>]*>Zaplaceno\.</)
    assert.match(html, />10\u00a0\/\u00a01\u00a0000</)
    assert.doesNotMatch(html, /maxlength/i)
  })

  it('draws a required field with its mark', async () => {
    let html = await renderToString(
      <CountedTextarea
        defaultValue=""
        hint="Uvidí ho každý."
        isRequired
        label="Důvod"
        limit={1000}
        name="reason"
        rows={3}
      />,
    )
    assert.match(html, /data-field-required/)
    assert.match(html, /<textarea (?=[^>]*name="reason")(?=[^>]*required)/)
  })

  it('describes the field by its error before the hint', async () => {
    let html = await renderToString(
      <CountedTextarea
        autofocus
        defaultValue=""
        error="Zkraťte text."
        hint="Co z úkolu vzešlo."
        label="Výsledek"
        limit={1000}
        name="result"
        rows={5}
      />,
    )
    assert.match(html, /<textarea (?=[^>]*autofocus)(?=[^>]*aria-invalid="true")/)
    assert.match(html, /data-field-error[\s\S]*Zkraťte text\.[\s\S]*data-field-hint/)
  })
})

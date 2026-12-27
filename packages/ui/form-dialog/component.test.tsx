import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { DialogTitle } from '../public/dialog-title/component.tsx'
import { renderInRequest } from '../render-in-request.ts'
import { FormDialog } from './component.tsx'

describe('FormDialog', () => {
  it('is one form with the token, sent as a whole page', async () => {
    let html = await renderInRequest(
      <FormDialog action="/settings/sections" noValidate>
        <DialogTitle>Přidat sekci</DialogTitle>
      </FormDialog>,
    )
    let form = /<form [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(form, /action="\/settings\/sections"/)
    assert.match(form, /method="post"/)
    assert.match(form, /data-rmx-document/)
    assert.match(form, /novalidate/i)
    assert.match(
      html,
      /<form [^>]*><input [^>]*name="_csrf"[^>]*><h2 [^>]*>Přidat sekci<\/h2><\/form>/,
    )
    assert.match(html, /max-width: 480px/)
  })
})

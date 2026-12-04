import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RequiredLegend } from './component.tsx'

describe('RequiredLegend', () => {
  it('draws the design system’s legend with the asterisk', async () => {
    let html = await renderToString(<RequiredLegend />)
    assert.equal(
      html,
      '<p class="vdm-form__legend">Pole označená <span aria-hidden="true" class="vdm-field__required">*</span><span class="vdm-sr-only">hvězdičkou</span> jsou povinná.</p>',
    )
  })

  it('reads as a whole sentence without the hidden asterisk', async () => {
    let html = await renderToString(<RequiredLegend />)
    let heard = html
      .replace(/<span aria-hidden="true"[^>]*>[^<]*<\/span>/g, '')
      .replace(/<[^>]+>/g, '')
    assert.equal(heard, 'Pole označená hvězdičkou jsou povinná.')
  })
})

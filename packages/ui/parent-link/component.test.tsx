import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ParentLink } from './component.tsx'

describe('ParentLink', () => {
  it('draws the way up with the `‹` outside the underlined name', async () => {
    let html = await renderToString(<ParentLink href="/nastaveni">Nastavení</ParentLink>)
    assert.equal(
      html,
      '<a href="/nastaveni" class="vdm-parentlink"><span aria-hidden="true">‹</span><span>Nastavení</span></a>',
    )
  })
})

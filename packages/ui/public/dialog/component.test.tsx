import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogTitle } from '../dialog-title/component.tsx'
import { Dialog } from './component.tsx'

describe('Dialog', () => {
  it('draws a modal dialog named by its title, over a backdrop that holds the Esc island first', async () => {
    let html = await renderToString(
      <Dialog maxWidth="460px">
        <DialogTitle>Odebrat účet?</DialogTitle>
      </Dialog>,
    )
    assert.match(
      html,
      /<\/head><div data-dialog-backdrop="" class="rmxc-[^"]+"><!-- rmx:h:[^ ]+ --><span hidden><\/span><!-- \/rmx:h --><div aria-labelledby="(dialog-title-[^"]+)" aria-modal="true" data-dialog="" role="dialog" style="max-width: ?460px;?" class="rmxc-[^"]+"><h2 id="\1" class="rmxc-[^"]+">Odebrat účet\?<\/h2><\/div><\/div><script /,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws its look with its own style', async () => {
    let html = await renderToString(
      <Dialog maxWidth="480px">
        <DialogTitle>Nové vydání</DialogTitle>
      </Dialog>,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*z-index: var\(--z-modal\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*box-shadow: var\(--shadow-xl\)/)
  })
})

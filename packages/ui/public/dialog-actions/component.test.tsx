import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogActions } from './component.tsx'

describe('DialogActions', () => {
  it('draws the row of a dialog’s buttons with its own style', async () => {
    let html = await renderToString(
      <DialogActions>
        <button type="submit">Uložit</button>
      </DialogActions>,
    )
    assert.match(
      html,
      /<div data-dialog-actions="" class="rmxc-[^" ]+"><button type="submit">Uložit<\/button><\/div>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*justify-content: flex-end/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<div>` through', async () => {
    let html = await renderToString(<DialogActions data-return="/nastaveni" />)
    assert.match(html, /<div data-return="\/nastaveni" data-dialog-actions=""/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogActionsAside } from '../dialog-actions-aside/component.tsx'
import { DialogActionsPair } from '../dialog-actions-pair/component.tsx'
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
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*flex-wrap: wrap/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('puts a third button alone at the start, the way out and the main action together', async () => {
    let html = await renderToString(
      <DialogActions>
        <DialogActionsAside>
          <button type="submit">Zahodit změny</button>
        </DialogActionsAside>
        <DialogActionsPair>
          <a href="/">Zpět</a>
          <button type="submit">Uložit změny</button>
        </DialogActionsPair>
      </DialogActions>,
    )
    assert.match(html, /margin-inline: -16px auto/)
    assert.match(
      html,
      /<div data-dialog-actions-aside=""[^>]*><button type="submit">Zahodit změny<\/button><\/div><div data-dialog-actions-pair=""[^>]*><a href="\/">Zpět<\/a><button/,
    )
  })

  it('passes the attributes of a `<div>` through', async () => {
    let html = await renderToString(<DialogActions data-return="/nastaveni" />)
    assert.match(html, /<div data-return="\/nastaveni" data-dialog-actions=""/)
  })
})

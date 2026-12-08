import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogCancel } from './component.tsx'

describe('DialogCancel', () => {
  it('draws a small ghost link, marked as the way out that Esc presses', async () => {
    let html = await renderToString(<DialogCancel href="/settings">Zrušit</DialogCancel>)
    assert.match(
      html,
      /<a href="\/settings" data-dialog-cancel="" data-size="sm" data-tone="neutral" data-variant="ghost" class="rmxc-[^"]+">Zrušit<\/a>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('starts focus on the way back when asked', async () => {
    let html = await renderToString(
      <DialogCancel autofocus href="/issues/VDM_2026_5">
        Zrušit
      </DialogCancel>,
    )
    assert.match(html, /<a autofocus href="\/issues\/VDM_2026_5" data-dialog-cancel=""/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CopyButton } from '../copy-button/component.tsx'
import { SendLinkRow } from './component.tsx'

describe('SendLinkRow', () => {
  it('takes the address and _Kopírovat_ as items of its own row, a refusal last', async () => {
    let html = await renderToString(
      <SendLinkRow>
        <CopyButton isCode shown="schuzky.test/m/abc" value="https://schuzky.test/m/abc" />
      </SendLinkRow>,
    )
    assert.match(html, /<div data-send-link-row="" class="rmxc-[^"]+">/)
    assert.match(html, /\[data-send-link-row\] > & \{[^}]*display: contents/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })
})

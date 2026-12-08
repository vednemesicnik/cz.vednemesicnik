import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ChangeTint } from './component.tsx'

describe('ChangeTint', () => {
  it('marks a block that just changed, and only then', async () => {
    let changed = await renderToString(<ChangeTint isChanged>Odkaz</ChangeTint>)
    let unchanged = await renderToString(<ChangeTint>Odkaz</ChangeTint>)
    assert.match(changed, /<div data-changed="" class="rmxc-[^"]+">Odkaz<\/div>/)
    assert.match(unchanged, /<div class="rmxc-[^"]+">Odkaz<\/div>/)
    assert.match(
      changed,
      /<style data-rmx-style[^>]*>[^<]*&\[data-changed\] \{\s*background-color: var\(--bg-accent\)/,
    )
    assert.doesNotMatch(changed, /class="[^"]*vdm-/)
  })
})

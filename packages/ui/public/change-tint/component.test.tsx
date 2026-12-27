import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ChangeTint } from './component.tsx'

describe('ChangeTint', () => {
  it('marks a block that just changed, and only then', async () => {
    let changed = await renderToString(
      <ChangeTint isChanged>
        <span>Odkaz</span>
      </ChangeTint>,
    )
    let unchanged = await renderToString(
      <ChangeTint>
        <span>Odkaz</span>
      </ChangeTint>,
    )
    assert.match(changed, /<div data-changed="" class="rmxc-[^"]+"><span>Odkaz<\/span><\/div>/)
    assert.match(unchanged, /<div class="rmxc-[^"]+"><span>Odkaz<\/span><\/div>/)
    assert.match(
      changed,
      /&\[data-changed\]::before \{\s*background-color: var\(--bg-accent\);\s*border-radius: var\(--changed-radius, var\(--radius-lg\)\)/,
    )
    assert.doesNotMatch(changed, /class="[^"]*vdm-/)
  })

  it('reaches past a block with no inset of its own', async () => {
    let html = await renderToString(
      <ChangeTint hasOverhang isChanged>
        <span>Eva Adamová</span>
      </ChangeTint>,
    )
    assert.match(html, /<div data-changed="" data-overhang=""/)
    assert.match(html, /&\[data-overhang\] \{\s*--changed-inset: 4px -8px/)
  })

  it('closes the block in no stacking context, which would hold its open menu under the rows below', async () => {
    let html = await renderToString(
      <ChangeTint isChanged>
        <span>Odkaz</span>
      </ChangeTint>,
    )
    assert.doesNotMatch(html, /z-index|isolation/)
    assert.match(html, /:where\(&\[data-changed\]\) > \* \{\s*position: relative/)
  })
})

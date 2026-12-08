import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { WaitLine } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>(?:(?!</style>)[\\s\\S])*'

describe('WaitLine', () => {
  it('draws a line hidden from a screen reader', async () => {
    let html = await renderToString(<WaitLine />)
    assert.match(html, /<span aria-hidden="true" data-wait-line="" class="rmxc-[^"]+"><\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('writes its place as an attribute, which its own style reads', async () => {
    let edge = await renderToString(<WaitLine place="edge" />)
    let window = await renderToString(<WaitLine place="window" />)
    assert.match(edge, /<span aria-hidden="true" data-place="edge" data-wait-line=""/)
    assert.match(window, /<span aria-hidden="true" data-place="window" data-wait-line=""/)
    assert.match(window, new RegExp(`${STYLE}&\\[data-place="window"\\] \\{[^}]*position: fixed`))
    assert.match(window, new RegExp(`${STYLE}z-index: var\\(--z-notification\\)`))
  })

  it('travels, stands still for reduced motion and keeps its colours when forced', async () => {
    let html = await renderToString(<WaitLine />)
    assert.match(html, new RegExp(`${STYLE}@keyframes vdm-wait-line-slide`))
    assert.match(html, new RegExp(`${STYLE}@media \\(prefers-reduced-motion: reduce\\)`))
    assert.match(html, new RegExp(`${STYLE}@media \\(forced-colors: active\\)`))
  })
})

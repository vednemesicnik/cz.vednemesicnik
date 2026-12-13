import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RollingNumber } from './component.tsx'

describe('RollingNumber', () => {
  it('says the number once as text and hides the wheels from a screen reader', async () => {
    let html = await renderToString(
      <RollingNumber
        format={{ currency: 'CZK', maximumFractionDigits: 0, style: 'currency' }}
        id="castka"
        value={1289}
      />,
    )
    assert.match(html, /<span id="castka" data-rolling-number="" class="rmxc-[^" ]+">/)
    assert.match(html, /<span class="vdm-sr-only">1 289 Kč<\/span><span aria-hidden="true"/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('stands each wheel at its digit and hides the leading zeros', async () => {
    let html = await renderToString(<RollingNumber value={42} />)
    let wheels = [
      ...html.matchAll(/<span([^>]*)style="[^"]*--rolling-number-position:\s*(\d+)/g),
    ].map(([, attributes, position]) => (attributes!.includes('data-hidden') ? 'hidden' : position))
    assert.deepEqual(wheels, ['hidden', 'hidden', 'hidden', 'hidden', 'hidden', '4', '2'])
  })

  it('moves only where the reader has not asked for less motion', async () => {
    let html = await renderToString(<RollingNumber value={1} />)
    let css = [...html.matchAll(/<style data-rmx-style[^>]*>([^<]*)/g)].map(([, text]) => text)
    let moving = css.filter((text) => text!.includes('transition:'))
    assert.equal(moving.length, 2)
    for (let text of moving) {
      assert.match(text!, /@media \(prefers-reduced-motion: no-preference\) \{[^}]*transition:/)
      assert.equal(text!.match(/transition:/g)?.length, 1)
    }
  })
})

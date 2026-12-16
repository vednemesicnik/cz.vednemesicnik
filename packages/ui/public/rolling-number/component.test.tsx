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

  it('registers the properties it animates, so that they run through the values between', async () => {
    let html = await renderToString(<RollingNumber value={42} />)
    for (let [name, syntax, inherits, initial] of [
      ['end', 'length', 'false', '0px'],
      ['position', 'number', 'true', '0'],
      ['presence', 'number', 'false', '1'],
      ['shift', 'length', 'false', '0px'],
      ['start', 'length', 'false', '0px'],
    ]) {
      assert.match(
        html,
        new RegExp(
          `@property --rolling-number-${name} \\{\\s*inherits: ${inherits};\\s*initial-value: ${initial};\\s*syntax: '<${syntax}>';\\s*\\}`,
        ),
      )
    }
  })

  it('stands each wheel at its digit and hides the leading zeros', async () => {
    let html = await renderToString(<RollingNumber value={42} />)
    let wheels = [
      ...html.matchAll(/<span([^>]*)style="[^"]*--rolling-number-position:\s*(\d+)/g),
    ].map(([, attributes, position]) => (attributes!.includes('data-hidden') ? 'hidden' : position))
    assert.deepEqual(wheels, ['hidden', 'hidden', 'hidden', 'hidden', 'hidden', '4', '2'])
  })

  it('takes the room of the digits that are seen', async () => {
    let html = await renderToString(
      <RollingNumber format={{ currency: 'EUR', style: 'currency' }} value={1289.5} />,
    )
    let room = html.match(/<span data-rolling-number-whole="">([^<]*)<\/span>([^<]*)/)
    assert.deepEqual(room?.slice(1), ['1\u00a0289', ',50'])
  })
})

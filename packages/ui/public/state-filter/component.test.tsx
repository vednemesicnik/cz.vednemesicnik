import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { StateFilter } from './component.tsx'

const ITEMS = [
  { count: 4, href: '/?state=open', isActive: true, label: 'Otevřená' },
  { count: 2, href: '/?state=waiting', isActive: false, isWaiting: true, label: 'Čeká' },
  { count: 0, href: '/?state=late', isActive: false, isWaiting: true, label: 'Pozdě' },
]

describe('StateFilter', () => {
  it('draws the filter as links, the active one current', async () => {
    let html = await renderToString(<StateFilter items={ITEMS} label="Stav" />)
    assert.match(html, /<nav aria-label="Stav" class="rmxc-[^"]+">/)
    assert.match(
      html,
      /<a aria-current="true" [^>]*href="\/\?state=open" class="rmxc-[^"]+">Otevřená<span class="rmxc-[^"]+">4<\/span><\/a>/,
    )
    assert.match(
      html,
      /<a data-rmx-reset-focus="false" data-rmx-reset-scroll="false" href="\/\?state=waiting" class=/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks a waiting count only when something waits', async () => {
    let html = await renderToString(<StateFilter items={ITEMS} label="Stav" />)
    assert.match(html, /Čeká<span data-attention="" class=/)
    assert.match(html, /Pozdě<span class=/)
  })

  it('draws the active item and the attention from its own style', async () => {
    let html = await renderToString(<StateFilter items={ITEMS} label="Stav" />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[aria-current="true"\]/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[data-attention\]/)
  })

  it('draws the focus ring after the chosen item’s shadow, so it replaces it', async () => {
    let html = await renderToString(<StateFilter items={ITEMS} label="Stav" />)
    assert.match(
      html,
      /&\[aria-current="true"\] \{[^}]*box-shadow: var\(--shadow-sm\)[^<]*&:focus-visible \{[^}]*box-shadow: var\(--focus-shadow\)[^}]*z-index: 1/,
    )
  })

  it('leaves out a count that says nothing', async () => {
    let items = [{ href: '/', isActive: true, label: 'Vše' }]
    let html = await renderToString(<StateFilter items={items} label="Stav" />)
    assert.match(html, />Vše<\/a>/)
  })

  it('opens at its end when one of the last two items is chosen, before any script', async () => {
    for (let [active, isAtEnd] of [
      [0, false],
      [1, true],
      [2, true],
    ] as const) {
      let items = ITEMS.map((item, index) => ({ ...item, isActive: index === active }))
      let html = await renderToString(<StateFilter items={items} label="Stav" />)
      assert.equal(/<div data-opens-at-end=""/.test(html), isAtEnd)
    }
  })
})

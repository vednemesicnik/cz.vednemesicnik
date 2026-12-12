import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RadioTile } from './component.tsx'

describe('RadioTile', () => {
  it('names a radio by the words on its tile', async () => {
    let html = await renderToString(
      <RadioTile checked name="kind" value="student">
        Student
      </RadioTile>,
    )
    assert.match(
      html,
      /<label data-radio-tile="" class="rmxc-[^" ]+"><input checked name="kind" value="student" type="radio" class="rmxc-[^" ]+" \/>Student<\/label>$/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('gives a chosen tile its answer’s colour through `data-tone`', async () => {
    let html = await renderToString(
      <RadioTile name="slot-1" tone="maybe" value="maybe">
        Když to bude nutné
      </RadioTile>,
    )
    assert.match(html, /<label data-radio-tile="" data-tone="maybe" class="rmxc-[^" ]+">/)
    assert.match(html, /&\[data-tone="yes"\]:has\(:checked\)/)
    assert.match(html, /&\[data-tone="maybe"\]:has\(:checked\)/)
    assert.match(html, /&\[data-tone="no"\]:has\(:checked\)/)
  })

  it('draws the chosen, focused and locked tile from its input', async () => {
    let html = await renderToString(<RadioTile name="kind" value="a" />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:has\(:checked\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:has\(:focus-visible\)/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&:has\(\[aria-disabled="true"\]:not\(:checked\)\)/,
    )
  })
})

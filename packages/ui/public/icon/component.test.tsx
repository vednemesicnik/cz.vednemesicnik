import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import type { IconName } from './component.tsx'
import { Icon } from './component.tsx'

const NAMES: IconName[] = [
  'check',
  'circle-alert',
  'circle-check',
  'copy',
  'external-link',
  'triangle-alert',
  'users',
  'x',
]

describe('Icon', () => {
  it('draws a Lucide icon as decoration, 16 px unless told otherwise', async () => {
    let html = await renderToString(<Icon name="check" />)
    assert.equal(
      html,
      '<svg aria-hidden="true" fill="none" focusable="false" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="16"><path d="M20 6 9 17l-5-5"></path></svg>',
    )
  })

  it('takes its size in pixels or as 1em', async () => {
    assert.match(await renderToString(<Icon name="x" size={22} />), /height="22"[^>]*width="22"/)
    assert.match(
      await renderToString(<Icon name="external-link" size="1em" />),
      /height="1em"[^>]*width="1em"/,
    )
  })

  it('passes the caller’s attributes and mix through', async () => {
    let placeStyle = css({ height: '1lh' })
    let html = await renderToString(<Icon data-off="" mix={placeStyle} name="copy" />)
    assert.match(html, /<svg aria-hidden="true"[^>]* data-off="" class="rmxc-[^"]+">/)
  })

  it('draws every icon on the list with shapes of its own', async () => {
    let drawn = new Set<string>()
    for (let name of NAMES) {
      let html = await renderToString(<Icon name={name} />)
      let shapes = html.replace(/^<svg[^>]*>|<\/svg>$/g, '')
      assert.ok(shapes.length > 0, name)
      drawn.add(shapes)
    }
    assert.equal(drawn.size, NAMES.length)
  })
})

import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { StatusTag, type StatusTone } from './component.tsx'

describe('StatusTag', () => {
  it('draws the tag in its tone', async () => {
    let html = await renderToString(<StatusTag tone="waiting">Čeká</StatusTag>)
    assert.match(
      html,
      /<span data-tone="waiting" class="rmxc-[^"]+"><span class="rmxc-[^"]+">Čeká<\/span><\/span>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('writes every tone as it is named', async () => {
    let tones: StatusTone[] = ['done', 'done-outline', 'neutral', 'problem', 'running', 'waiting']
    for (let tone of tones) {
      let html = await renderToString(<StatusTag tone={tone}>Stav</StatusTag>)
      assert.match(html, new RegExp(`data-tone="${tone}"`))
    }
  })

  it('draws its look with its own style, not the stylesheet', async () => {
    let html = await renderToString(<StatusTag tone="problem">Neběží</StatusTag>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[data-tone="problem"\]/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-detail-header-about\] &/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*@container \(width >= 438px\)/)
  })

  it('marks a tag on a tint and a tag beside its line', async () => {
    let html = await renderToString(
      <StatusTag isInline isOnTint tone="neutral">
        Bez odpovědi
      </StatusTag>,
    )
    assert.match(html, /<span data-inline="" data-on-tint="" data-tone="neutral"/)

    let plain = await renderToString(<StatusTag tone="neutral">Bez odpovědi</StatusTag>)
    assert.match(plain, /<\/head><span data-tone="neutral" class=/)
  })

  it('draws the detail line only when given', async () => {
    let html = await renderToString(
      <StatusTag detail="založen 10. 11." tone="neutral">
        Píše se
      </StatusTag>,
    )
    assert.match(html, />Píše se<\/span><span class="rmxc-[^"]+">založen 10. 11.<\/span><\/span>/)

    let bare = await renderToString(<StatusTag tone="neutral">Píše se</StatusTag>)
    assert.match(bare, />Píše se<\/span><\/span>$/)
  })

  it('keeps a mix and the attributes of its caller', async () => {
    let html = await renderToString(
      <StatusTag aria-describedby="about" mix={css({ marginTop: '8px' })} tone="done">
        Hotovo
      </StatusTag>,
    )
    assert.match(
      html,
      /<span aria-describedby="about" data-tone="done" class="rmxc-[^" ]+ rmxc-[^" ]+">/,
    )
  })
})

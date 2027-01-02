import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ChipNote } from '../chip-note/component.tsx'
import { ChipRemove } from '../chip-remove/component.tsx'
import { Chip } from './component.tsx'

describe('Chip', () => {
  it('draws a name, its note and the cross that names what it removes', async () => {
    let html = await renderToString(
      <Chip>
        Redakční rada<ChipNote>7 lidí</ChipNote>
        <ChipRemove label="Odebrat Redakční rada" />
      </Chip>,
    )
    assert.match(html, /<span data-chip="" data-tone="default" class="rmxc-[^"]+">Redakční rada/)
    assert.match(html, /<span data-chip-note="" class="rmxc-[^"]+">7 lidí<\/span>/)
    assert.match(
      html,
      /<button aria-label="Odebrat Redakční rada" data-chip-remove="" type="button" class="rmxc-[^"]+"><svg aria-hidden="true"/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('keeps one corner however many lines its name takes', async () => {
    let html = await renderToString(<Chip>Redakční rada</Chip>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*border-radius: var\(--radius-2xl\)/)
  })

  it('reads its tone from an attribute of its one style', async () => {
    let html = await renderToString(<Chip tone="muted">Čeká</Chip>)
    assert.match(html, /data-tone="muted"/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[data-tone="muted"\]/)
  })
})

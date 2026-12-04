import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ButtonLink } from './component.tsx'

describe('ButtonLink', () => {
  it('draws a medium button of its emphasis', async () => {
    let html = await renderToString(
      <ButtonLink emphasis="primary" href="/vydani/nove">
        Nové vydání
      </ButtonLink>,
    )
    assert.equal(html, '<a href="/vydani/nove" class="vdm-btn vdm-btn--primary">Nové vydání</a>')
  })

  it('adds the size and the full width', async () => {
    let small = await renderToString(
      <ButtonLink emphasis="ghost" href="/" size="sm">
        Zrušit
      </ButtonLink>,
    )
    assert.match(small, /class="vdm-btn vdm-btn--ghost vdm-btn--sm"/)

    let large = await renderToString(
      <ButtonLink emphasis="outline" href="/" isFullWidth size="lg">
        Otevřít obrázky
      </ButtonLink>,
    )
    assert.match(large, /class="vdm-btn vdm-btn--outline vdm-btn--lg vdm-btn--full-width"/)
  })

  it('passes the attributes of an `<a>` through', async () => {
    let html = await renderToString(
      <ButtonLink
        aria-describedby="about"
        autofocus
        data-rmx-document
        emphasis="outline"
        href="https://drive.google.com/drive/folders/folder-id"
        rel="noopener"
        size="sm"
        target="_blank"
      >
        Otevřít složku
      </ButtonLink>,
    )
    assert.match(html, /aria-describedby="about"/)
    assert.match(html, /autofocus/)
    assert.match(html, /data-rmx-document/)
    assert.match(html, /rel="noopener"/)
    assert.match(html, /target="_blank"/)
  })
})

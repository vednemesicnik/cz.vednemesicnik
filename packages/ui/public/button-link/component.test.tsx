import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ButtonLink } from './component.tsx'

describe('ButtonLink', () => {
  it('draws a medium solid primary', async () => {
    let html = await renderToString(<ButtonLink href="/vydani/nove">Nové vydání</ButtonLink>)
    assert.match(
      html,
      /<a href="\/vydani\/nove" data-size="md" data-tone="primary" data-variant="solid" class="rmxc-[^"]+">Nové vydání<\/a>/,
    )
  })

  it('adds the size and the full width', async () => {
    let small = await renderToString(
      <ButtonLink href="/" size="sm" variant="ghost">
        Zrušit
      </ButtonLink>,
    )
    assert.match(small, /data-size="sm" data-tone="neutral" data-variant="ghost"/)

    let large = await renderToString(
      <ButtonLink href="/" isFullWidth size="lg" variant="outline">
        Otevřít obrázky
      </ButtonLink>,
    )
    assert.match(
      large,
      /data-full-width="" data-size="lg" data-tone="neutral" data-variant="outline"/,
    )
  })

  it('draws a ghost in the tone it is given', async () => {
    let html = await renderToString(
      <ButtonLink href="/" tone="danger" variant="ghost">
        Zamítnout
      </ButtonLink>,
    )
    assert.match(html, /data-tone="danger" data-variant="ghost"/)
  })

  it('passes the attributes of an `<a>` through', async () => {
    let html = await renderToString(
      <ButtonLink
        aria-describedby="about"
        autofocus
        data-rmx-document
        href="https://drive.google.com/drive/folders/folder-id"
        rel="noopener"
        size="sm"
        target="_blank"
        variant="outline"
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

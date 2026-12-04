import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Link } from './component.tsx'

describe('Link', () => {
  it('draws the design system’s text link', async () => {
    let html = await renderToString(<Link href="/nastaveni/ulohy">Úlohy</Link>)
    assert.equal(html, '<a href="/nastaveni/ulohy" class="vdm-link">Úlohy</a>')
  })

  it('passes the attributes of an `<a>` through', async () => {
    let html = await renderToString(
      <Link
        aria-disabled="true"
        data-pending-lock=""
        href="/"
        id="fix"
        rel="noopener"
        target="_blank"
      >
        Opravit údaje
      </Link>,
    )
    assert.match(html, /aria-disabled="true"/)
    assert.match(html, /data-pending-lock=""/)
    assert.match(html, /id="fix"/)
    assert.match(html, /rel="noopener"/)
    assert.match(html, /target="_blank"/)
  })

  it('keeps its own class beside a `mix`', async () => {
    let html = await renderToString(
      <Link href="/" mix={css({ alignSelf: 'flex-start' })}>
        Další článek
      </Link>,
    )
    assert.match(html, /class="vdm-link [^"]+"/)
  })
})

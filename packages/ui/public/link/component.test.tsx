import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Link } from './component.tsx'

describe('Link', () => {
  it('draws the design system’s text link', async () => {
    let html = await renderToString(<Link href="/nastaveni/ulohy">Úlohy</Link>)
    assert.match(html, /<a href="\/nastaveni\/ulohy" class="rmxc-[^" ]+">Úlohy<\/a>$/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws its look with its own style, and the solo card’s rules for it', async () => {
    let html = await renderToString(<Link href="/">Opravit údaje</Link>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*text-decoration: underline/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*:where\(\[data-callout-title\], strong/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-callout-list\] &[^<]*color: inherit/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-solo-card\] & \{/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*@media \(max-width: 767\.98px\)/)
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

  it('keeps its own style beside a `mix`', async () => {
    let html = await renderToString(
      <Link href="/" mix={css({ alignSelf: 'flex-start' })}>
        Další článek
      </Link>,
    )
    assert.match(html, /<a href="\/" class="rmxc-[^" ]+ rmxc-[^" ]+">/)
  })

  it('closes the focus ring on each line of a link that wraps', async () => {
    let html = await renderToString(<Link href="/">Opravit údaje</Link>)
    assert.match(html, /[^-]box-decoration-break: clone[^}]*-webkit-box-decoration-break: clone/)
    let focused = /&:focus-visible \{([^}]*)\}/.exec(html)?.[1] ?? ''
    assert.match(focused, /box-shadow: var\(--focus-shadow\)/)
    assert.doesNotMatch(
      focused,
      /box-decoration-break/,
      'set on focus, it moves the text in Safari',
    )
  })
})

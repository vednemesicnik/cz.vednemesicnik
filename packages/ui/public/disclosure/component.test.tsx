import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Disclosure } from './component.tsx'

describe('Disclosure', () => {
  it('keeps its content closed under a line with a chevron before the words', async () => {
    let html = await renderToString(
      <Disclosure summary="Zobrazit podrobnosti">
        <p>Drive 503</p>
      </Disclosure>,
    )
    assert.match(
      html,
      /<details data-disclosure="" data-variant="link" class="rmxc-[^"]+"><summary class="[^"]+"><svg aria-hidden="true"[^>]*><path[^>]*><\/path><\/svg><span class="[^"]+">Zobrazit podrobnosti<\/span><\/summary><div class="[^"]+"><p>Drive 503<\/p><\/div><\/details>$/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('is open from the start only when it is asked to be', async () => {
    let open = await renderToString(<Disclosure isOpen summary="Váš neuložený důvod" />)
    assert.match(open, /<details[^>]* open[ >=]/)
    let closed = await renderToString(<Disclosure isOpen={false} summary="Důvod zrušení" />)
    assert.doesNotMatch(closed, /<details[^>]* open/)
  })

  it('names a part of a record quietly', async () => {
    let html = await renderToString(<Disclosure summary="Předchozí znění" variant="quiet" />)
    assert.match(html, /<details data-disclosure="" data-variant="quiet"/)
    assert.match(html, /\[data-variant="quiet"\] > & \{[^}]*color: var\(--text-secondary\)/)
    assert.match(html, /\[data-variant="quiet"\] > summary > & \{[^}]*text-decoration: none/)
  })

  it('takes the ink of a callout’s text, and draws the ring round the words', async () => {
    let html = await renderToString(<Disclosure summary="Zobrazit podrobnosti" />)
    assert.match(html, /\[data-callout\] \[data-disclosure\] > & \{[^}]*color: inherit/)
    assert.match(html, /summary:focus-visible > & \{[^}]*box-shadow: var\(--focus-shadow\)/)
  })

  it('passes the attributes of a `<details>` through, a `mix` included', async () => {
    let html = await renderToString(
      <Disclosure data-shelf="" id="more" mix={css({ marginTop: '8px' })} summary="Další" />,
    )
    assert.match(html, /<details data-shelf="" id="more" data-disclosure=""/)
    assert.match(html, /margin-top: 8px/)
  })
})

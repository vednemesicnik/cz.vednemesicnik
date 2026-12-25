import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ProseTable } from '../prose-table/component.tsx'
import { Prose } from './component.tsx'

describe('Prose', () => {
  it('draws its bare children in the prose measure, without a design-system class', async () => {
    let html = await renderToString(
      <Prose>
        <h2>Časté chyby</h2>
        <p>Text</p>
      </Prose>,
    )
    assert.match(
      html,
      /<div data-prose="" class="rmxc-[^"]+"><h2>Časté chyby<\/h2><p>Text<\/p><\/div>/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*max-width: 680px/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('wraps a long line of code rather than widening the page', async () => {
    let html = await renderToString(<Prose />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*white-space: pre-wrap/)
  })

  it('closes the focus ring on each line of a link that wraps', async () => {
    let html = await renderToString(<Prose />)
    assert.match(
      html,
      /& a:focus-visible \{[^}]*box-decoration-break: clone[^}]*box-shadow: var\(--focus-shadow\)[^}]*-webkit-box-decoration-break: clone/,
    )
  })
})

describe('ProseTable', () => {
  it('is a named region the keyboard can focus and scroll sideways', async () => {
    let html = await renderToString(
      <ProseTable label="Tabulka">
        <table />
      </ProseTable>,
    )
    assert.match(
      html,
      /<div aria-label="Tabulka" data-prose-table="" role="region" tabindex="0" class="rmxc-[^"]+"><table><\/table><\/div>/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*overflow-x: auto/)
  })
})

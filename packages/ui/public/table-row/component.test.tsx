import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { TableRowTitle } from '../table-row-title/component.tsx'
import { TableRow } from './component.tsx'

describe('TableRow', () => {
  it('draws a row on its grid', async () => {
    let html = await renderToString(
      <TableRow columns="1fr 120px" id="issue-1">
        <TableRowTitle href="/issues/1" sub="založeno 3. 11. 2026" title="VDM_2026_5" />
      </TableRow>,
    )
    assert.match(
      html,
      /<div id="issue-1" role="row" style="grid-template-columns: 1fr 120px;" class="rmxc-[^"]+"><div role="cell" class="rmxc-[^"]+"><a href="\/issues\/1" class="rmxc-[^"]+">VDM_2026_5<\/a><span class="rmxc-[^"]+">založeno 3\. 11\. 2026<\/span><\/div><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('writes each state of the row as an attribute', async () => {
    let html = await renderToString(
      <TableRow columns="1fr" isChanged isHead isLast isMuted isSelected>
        Řádek
      </TableRow>,
    )
    assert.match(
      html,
      /<div data-changed="" data-head="" data-last="" data-muted="" data-selected="" role="row"/,
    )
  })

  it('draws the states and the sticky head from its own style', async () => {
    let html = await renderToString(<TableRow columns="1fr">Řádek</TableRow>)
    for (let selector of [
      '&\\[data-selected\\]',
      '&\\[data-changed\\]',
      '&\\[data-muted\\]',
      '&\\[data-last\\]',
    ]) {
      assert.match(html, new RegExp(`<style data-rmx-style[^>]*>[^<]*${selector}`))
    }
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-table\] > &\[data-head\]/)
    assert.match(html, /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*grid-column: 1 \/ -1/)
  })

  it('draws the slab of a change as wide as the row, and off the frame in a framed table', async () => {
    let html = await renderToString(<TableRow columns="1fr">Řádek</TableRow>)
    assert.match(html, /\{\s*--changed-inset: 4px 0;/)
    assert.match(html, /\[data-table\]\[data-framed\] > & \{\s*--changed-inset: 4px;/)
  })

  it('keeps a row shown to somebody clear of the sticky head', async () => {
    let html = await renderToString(<TableRow columns="1fr">Řádek</TableRow>)
    assert.match(html, /\[data-table\] > &:not\(\[data-head\]\) \{\s*scroll-margin-top: 40px/)
  })

  it('puts the focus on a title only when asked to', async () => {
    let focused = await renderToString(<TableRowTitle href="/issues/1" isFocused title="Vydání" />)
    assert.match(focused, /<a(?=[^>]*\sautofocus\b)[^>]*href="\/issues\/1"/)
    let plain = await renderToString(<TableRowTitle href="/issues/1" title="Vydání" />)
    assert.doesNotMatch(plain, /autofocus/)
  })

  it('draws a title with nothing to open in the link’s weight', async () => {
    let html = await renderToString(<TableRowTitle sub="každé ráno" title="Přehled" />)
    assert.match(
      html,
      /<div role="cell" class="rmxc-[^"]+"><span class="rmxc-[^"]+">Přehled<\/span><span class="rmxc-[^"]+">každé ráno<\/span><\/div>/,
    )
    assert.doesNotMatch(html, /<a /)
  })

  it('opens a Doc in a new tab and says so', async () => {
    let html = await renderToString(
      <TableRowTitle href="https://docs.test/d/1" isNewTab title="Text" />,
    )
    assert.match(
      html,
      /<a href="https:\/\/docs\.test\/d\/1" rel="noopener" target="_blank" class="rmxc-[^"]+">Text<span class="vdm-sr-only">/,
    )
  })
})

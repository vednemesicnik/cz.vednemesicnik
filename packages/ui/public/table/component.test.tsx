import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { TableActionsHeader } from '../table-actions-header/component.tsx'
import { TableBand } from '../table-band/component.tsx'
import { TableRow } from '../table-row/component.tsx'
import { Table } from './component.tsx'

describe('Table', () => {
  it('names the table and holds its rows as direct children', async () => {
    let html = await renderToString(
      <Table label="Vydání">
        <TableRow columns="1fr 44px" isHead>
          <span role="columnheader">Vydání</span>
          <TableActionsHeader />
        </TableRow>
      </Table>,
    )
    assert.match(
      html,
      /<div aria-label="Vydání" data-table="" role="table" class="rmxc-[^"]+"><div data-head="" role="row"/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('stands in a frame only where it is asked for', async () => {
    let framed = await renderToString(
      <Table isFramed label="Úlohy na pozadí">
        Řádek
      </Table>,
    )
    assert.match(framed, /<div aria-label="Úlohy na pozadí" data-framed="" data-table=""/)
    let plain = await renderToString(<Table label="Vydání">Řádek</Table>)
    assert.doesNotMatch(plain, /<div[^>]* data-framed/)
  })

  it('scrolls sideways on two tracks below 1024 px, holding what is hidden in it', async () => {
    let html = await renderToString(<Table label="Vydání">Řádek</Table>)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*grid-template-columns: 100% auto/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*overflow-x: auto/)
    assert.match(html, /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*position: relative/)
  })
})

describe('TableActionsHeader', () => {
  it('names the actions column for a screen reader only', async () => {
    let html = await renderToString(<TableActionsHeader />)
    assert.equal(html, '<span role="columnheader"><span class="vdm-sr-only">Akce</span></span>')
  })
})

describe('TableBand', () => {
  it('draws one cell across the table, its states as attributes', async () => {
    let html = await renderToString(
      <TableBand isLast isSelected>
        Detail
      </TableBand>,
    )
    assert.match(
      html,
      /<div data-last="" data-selected="" data-table-band="" role="row" class="rmxc-[^"]+"><div role="cell" class="rmxc-[^"]+">Detail<\/div><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('spans the table scrolled sideways while its content keeps the visible width', async () => {
    let html = await renderToString(<TableBand>Detail</TableBand>)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*grid-template-columns: subgrid/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*\[data-table\] > &/)
    assert.match(html, /<style data-rmx-style[^>]*>(?:(?!<\/style>)[\s\S])*margin-right: 20px/)
  })
})

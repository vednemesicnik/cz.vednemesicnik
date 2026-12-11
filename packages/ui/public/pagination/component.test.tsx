import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { pageNumbers, Pagination } from './component.tsx'

function hrefOf(page: number): string {
  return page === 1 ? '/past' : `/past?page=${page}`
}

describe('pageNumbers', () => {
  it('lists every page while a gap would hide only one', () => {
    assert.deepEqual(pageNumbers(1, 3), [1, 2, 3])
    assert.deepEqual(pageNumbers(3, 5), [1, 2, 3, 4, 5])
  })

  it('keeps the ends and the current page’s neighbours, with a gap between', () => {
    assert.deepEqual(pageNumbers(1, 9), [1, 2, 'gap', 9])
    assert.deepEqual(pageNumbers(5, 9), [1, 'gap', 4, 5, 6, 'gap', 9])
    assert.deepEqual(pageNumbers(9, 9), [1, 'gap', 8, 9])
  })
})

describe('Pagination', () => {
  it('draws nothing for one page', async () => {
    assert.equal(await renderToString(<Pagination current={1} hrefOf={hrefOf} pages={1} />), '')
  })

  it('draws a named nav with the current page marked and the steps as links', async () => {
    let html = await renderToString(<Pagination current={2} hrefOf={hrefOf} pages={3} size="sm" />)
    assert.match(html, /<nav aria-label="Stránkování" data-size="sm">/)
    assert.match(html, /<a data-step="" href="\/past" rel="prev" class="rmxc-[^"]+">/)
    assert.match(html, /<a data-step="" href="\/past\?page=3" rel="next" class="rmxc-[^"]+">/)
    assert.match(
      html,
      /<span aria-current="page" class="rmxc-[^"]+"><span class="vdm-sr-only">Stránka <\/span>2<\/span>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('keeps a step at the end in place, dimmed, without a link', async () => {
    let html = await renderToString(<Pagination current={1} hrefOf={hrefOf} pages={2} />)
    assert.match(
      html,
      /<span data-disabled="" data-step="" class="rmxc-[^"]+"><span class="vdm-sr-only">Předchozí stránka<\/span>/,
    )
    assert.doesNotMatch(html, /rel="prev"/)
  })

  it('hides the ellipsis from a screen reader', async () => {
    let html = await renderToString(<Pagination current={1} hrefOf={hrefOf} pages={9} />)
    assert.match(html, /<li aria-hidden="true" class="rmxc-[^"]+">…<\/li>/)
  })
})

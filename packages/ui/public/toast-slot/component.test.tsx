import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CardPage } from '../card-page/component.tsx'
import { PAGE_COLUMN } from '../page-column.ts'
import { Toast } from '../toast/component.tsx'
import { ToastText } from '../toast-text/component.tsx'
import { TOAST_ROOM, toastScrollPadding } from '../toast-room.ts'
import { ToastSlot } from './component.tsx'

const pageStyle = css({ ...PAGE_COLUMN, ...TOAST_ROOM })

describe('ToastSlot', () => {
  it('marks itself, with its own style and no class of the design system', async () => {
    let html = await renderToString(
      <ToastSlot tallest={83}>
        <Toast tone="neutral">
          <ToastText>Uloženo.</ToastText>
        </Toast>
      </ToastSlot>,
    )
    assert.match(html, /<div data-toast-slot="" class="rmxc-[^"]+"><style>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('stands sticky at the page’s end once a toast is in it', async () => {
    let html = await renderToString(<ToastSlot tallest={83} />)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&:has\(\[data-toast\]\) \{[^}]*position: sticky/,
    )
  })

  it('stands fixed over a page of one card, so the card keeps its place', async () => {
    let html = await renderToString(
      <CardPage>
        <ToastSlot tallest={83} />
      </CardPage>,
    )
    assert.match(html, /<div data-card-page=""[^>]*><div data-toast-slot=""/)
    assert.match(html, /\[data-card-page\] > &:has\(\[data-toast\]\) \{[^}]*position: fixed/)
  })

  it('lets focus scroll clear of the tallest toast while one stands', async () => {
    let html = await renderToString(<ToastSlot tallest={122} />)
    assert.ok(
      html.includes('html:has([data-toast-slot] [data-toast]) { scroll-padding-bottom: 180px }'),
    )
    assert.ok(
      html.includes(
        '@media (max-width: 767.98px) { html:has([data-toast-slot] [data-toast]) { scroll-padding-bottom: 172px } }',
      ),
    )
  })

  it('counts the toast of a failed page change where the app’s own are shorter', async () => {
    let html = await renderToString(<ToastSlot tallest={83} />)
    assert.ok(
      html.includes('html:has([data-toast-slot] [data-toast]) { scroll-padding-bottom: 161px }'),
    )
  })
})

describe('TOAST_ROOM', () => {
  it('moves the page’s bottom padding above a toast in its slot', async () => {
    let html = await renderToString(
      <main mix={pageStyle}>
        <ToastSlot tallest={83} />
      </main>,
    )
    assert.match(html, /&:has\(> \[data-toast-slot\] \[data-toast\]\) \{[^}]*padding-bottom: 18px/)
  })
})

describe('toastScrollPadding', () => {
  it('takes another root for a room of its own', () => {
    assert.equal(
      toastScrollPadding(154, 'html:has([data-x])'),
      'html:has([data-x]) { scroll-padding-bottom: 212px }' +
        ' @media (max-width: 767.98px) { html:has([data-x]) { scroll-padding-bottom: 204px } }',
    )
  })
})

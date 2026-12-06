import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ToastActionLink } from '../toast-action-link/component.tsx'
import { ToastClose } from '../toast-close/component.tsx'
import { ToastText } from '../toast-text/component.tsx'
import { Toast } from './component.tsx'

describe('Toast', () => {
  it('draws a neutral toast with its text', async () => {
    let html = await renderToString(
      <Toast tone="neutral">
        <ToastText>Uloženo.</ToastText>
      </Toast>,
    )
    assert.match(
      html,
      /<div data-tone="neutral" data-toast="" class="rmxc-[^"]+"><span class="rmxc-[^"]+">Uloženo\.<\/span><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('leads an error with its icon, and marks a closed and a leaving toast', async () => {
    let error = await renderToString(
      <Toast isClosed tone="error">
        <ToastText>Nepovedlo se.</ToastText>
      </Toast>,
    )
    assert.match(
      error,
      /<div data-tone="error" data-toast="" data-closed="" class="rmxc-[^"]+"><svg aria-hidden="true"/,
    )

    let leaving = await renderToString(
      <Toast isLeaving tone="neutral">
        <ToastText>Hotovo.</ToastText>
      </Toast>,
    )
    assert.match(leaving, /<style>@keyframes toast-leave/)
    assert.match(leaving, /<div data-leaving="" data-tone="neutral" data-toast=""/)
  })

  it('marks its action and its close, which find each other through the toast', async () => {
    let html = await renderToString(
      <Toast tone="neutral">
        <ToastText>Souhlas zaznamenán.</ToastText>
        <ToastActionLink href="/review">Zobrazit</ToastActionLink>
        <ToastClose />
      </Toast>,
    )
    assert.match(html, /<a href="\/review" data-toast-action="" class="rmxc-[^"]+">Zobrazit<\/a>/)
    assert.match(
      html,
      /<button aria-label="Zavřít hlášku" type="button" data-toast-close="" class="rmxc-[^"]+">/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&:has\(\[data-toast-action\], \[data-toast-close\]\)/,
    )
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*\[data-toast\]:has\(\[data-toast-action\]\) &/,
    )
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*\[data-toast\]:has\(\[data-toast-close\]\) &::after/,
    )
  })
})

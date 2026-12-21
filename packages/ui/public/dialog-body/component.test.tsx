import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Callout } from '../callout/component.tsx'
import { DialogText } from '../dialog-text/component.tsx'
import { DialogBody } from './component.tsx'

describe('DialogBody', () => {
  it('draws the body of a dialog, its paragraphs inside', async () => {
    let html = await renderToString(
      <DialogBody>
        <DialogText>Rozhodnutí nejde později změnit.</DialogText>
      </DialogBody>,
    )
    assert.match(
      html,
      /<div data-dialog-body="" class="rmxc-[^" ]+">.*<p data-dialog-text="" class="rmxc-[^" ]+">Rozhodnutí nejde později změnit\.<\/p><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('starts with the empty region of a failed page change, above the dialog’s own Callout', async () => {
    let html = await renderToString(
      <DialogBody>
        <Callout tone="error">Odebrání se neprovedlo.</Callout>
      </DialogBody>,
    )
    assert.match(
      html,
      /<div data-dialog-body=""[^>]*>(?:<!--[^>]*-->)?<div role="alert" data-page-change-callout=""[^>]*><\/div>(?:<!--[^>]*-->)?<div [^>]*data-callout=""/,
    )
  })

  it('hides an older error of the dialog while it says a failure, and keeps a warning', async () => {
    let html = await renderToString(
      <DialogBody>
        <Callout tone="error">Odebrání se neprovedlo.</Callout>
      </DialogBody>,
    )
    assert.match(html, /<div [^>]*data-callout="" data-tone="error"/)
    assert.ok(
      html.includes(
        '~ :is([data-callout][data-tone="error"], :has(> [data-callout][data-tone="error"]))',
      ),
    )
  })

  it('draws its look with its own style', async () => {
    let html = await renderToString(<DialogBody />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*gap: 12px/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: var\(--font-size-sm\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*color: var\(--text-secondary\)/)
  })

  it('passes the attributes of a `<div>` through', async () => {
    let html = await renderToString(<DialogBody id="body" />)
    assert.match(html, /<div id="body" data-dialog-body=""/)
  })
})

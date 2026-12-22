import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CopyButton } from './component.tsx'

describe('CopyButton', () => {
  it('draws the value and _Kopírovat_ beside it, with a quiet status', async () => {
    let html = await renderToString(
      <CopyButton shown="jana.novakova" value="jana.novakova@vednemesicnik.test" />,
    )
    assert.match(
      html,
      /<span data-copy-button="" class="rmxc-[^"]+"><span class="rmxc-[^"]+">jana\.novakova<\/span><button/,
    )
    assert.match(
      html,
      /<span class="vdm-sr-only">Kopírovat jana\.novakova@vednemesicnik\.test<\/span>/,
    )
    assert.match(html, /<span data-off="" class="rmxc-[^"]+">Zkopírováno<\/span>/)
    assert.match(html, /<span role="status" class="vdm-sr-only"><\/span>/)
    assert.doesNotMatch(html, /data-code=""/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('shows a code in a monospace face', async () => {
    let html = await renderToString(
      <CopyButton isCode shown="publikace.test/n/abc" value="https://publikace.test/n/abc" />,
    )
    assert.match(html, /<span data-code="" data-copy-button="" class="rmxc-[^"]+">/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-code\] > & \{[^}]*ui-monospace/)
  })

  it('links the value that leads somewhere', async () => {
    let html = await renderToString(
      <CopyButton href="tel:+420604123456" shown="604 123 456" value="604 123 456" />,
    )
    assert.match(html, /<a href="tel:\+420604123456"[^>]*>604 123 456<\/a><\/span><button/)
  })
})

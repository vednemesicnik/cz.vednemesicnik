import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SignedOutCard } from './component.tsx'

describe('SignedOutCard', () => {
  it('says when, and offers the way back in and Google’s own sign-out', async () => {
    let html = await renderToString(
      <SignedOutCard signInHref="/sign-in/google" signedOutAt="ve 14:38" />,
    )
    assert.match(html, /<div data-sign-in-card="" class="rmxc-[^"]+">/)
    assert.match(html, /<h1 class="rmxc-[^"]+">Jste odhlášeni<\/h1>/)
    assert.match(
      html,
      /Odhlášeno ve 14:38\. Na sdíleném počítači se ještě odhlaste z\u00a0účtu Google\./,
    )
    assert.match(html, /href="\/sign-in\/google"[^>]*>Přihlásit se znovu/)
    assert.match(html, /href="https:\/\/accounts\.google\.com\/Logout"/)
  })

  it('drops the time a reload has lost and keeps the rest', async () => {
    let html = await renderToString(<SignedOutCard signInHref="/sign-in/google" />)
    assert.match(
      html,
      /<p data-sign-in-text="" class="rmxc-[^" ]+">Na sdíleném počítači se ještě odhlaste z\u00a0účtu Google\.<\/p>/,
    )
  })
})

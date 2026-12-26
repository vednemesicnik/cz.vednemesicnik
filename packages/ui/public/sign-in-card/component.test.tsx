import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SignInCard } from './component.tsx'

const CARD = {
  note: 'S účtem @vednemesicnik.test.',
  signInHref: '/sign-in/google',
  title: 'Přihlášení do Portálu',
}

describe('SignInCard', () => {
  it('names the app and leads to Google by a whole page', async () => {
    let html = await renderToString(<SignInCard {...CARD} />)
    assert.match(html, /<h1[^>]*>Přihlášení do Portálu<\/h1>/)
    assert.match(html, /<a[^>]* data-rmx-document[^>]* href="\/sign-in\/google"/)
    assert.match(html, /Přihlásit se přes Google/)
    assert.match(html, /S účtem @vednemesicnik\.test\./)
    assert.doesNotMatch(html, /data-callout=/)
  })

  it('says a refusal as an error and an expired sign-in as news', async () => {
    let refused = await renderToString(<SignInCard {...CARD} message="Vyberte jiný účet." />)
    let expired = await renderToString(
      <SignInCard {...CARD} isExpired message="Přihlášení vypršelo." />,
    )
    assert.match(refused, /Vyberte jiný účet\./)
    assert.match(expired, /Přihlášení vypršelo\./)
    assert.match(refused, /data-tone="error"/)
    assert.match(expired, /data-tone="info"/)
  })
})

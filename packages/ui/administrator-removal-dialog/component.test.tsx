import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { describe, it } from 'remix/test'

import { NBSP } from '../public/typography.ts'
import { AdministratorRemovalDialog } from './component.tsx'

/** The dialog as the page of a request, whose form carries its token. */
async function drawn(displayName: string | null): Promise<string> {
  let router = createRouter({
    middleware: [
      session(createCookie('session', { secrets: ['test'] }), createMemorySessionStorage()),
      csrf(),
      asyncContext(),
    ],
  })
  let dialog = (
    <AdministratorRemovalDialog
      action="/admin/settings/admins/1/remove"
      backHref="/admin/settings"
      displayName={displayName}
      email="tomas.dvorak@vednemesicnik.test"
      whatStays="Přihlásit se může dál."
    />
  )
  router.map('*', async () => new Response(await renderToString(dialog)))
  let answer = await router.fetch(new Request('https://app.vednemesicnik.test/'))
  return (await answer.text()).replaceAll(NBSP, ' ')
}

describe('AdministratorRemovalDialog', () => {
  it('says what the account loses and what stays, and starts on the way back', async () => {
    let html = await drawn('Tomáš Dvořák')
    assert.match(html, /Účet hned přijde o možnost měnit Nastavení\. Přihlásit se může dál\./)
    assert.match(html, /<strong[^>]*>Tomáš Dvořák<\/strong>/)
    assert.match(html, /<form [^>]*action="\/admin\/settings\/admins\/1\/remove"/)
    assert.match(html, /<a [^>]*autofocus[^>]*>Zpět<\/a>/)
  })

  it('names somebody without a name by the address, once', async () => {
    let text = (await drawn(null)).replaceAll(/<style[^>]*>[^<]*<\/style>|<[^>]*>/g, '')
    assert.equal(text.split('tomas.dvorak@vednemesicnik.test').length, 2)
  })
})

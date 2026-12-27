import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { NBSP } from '../public/typography.ts'
import { renderInRequest } from '../render-in-request.ts'
import { AdministratorRemovalDialog } from './component.tsx'

/** The dialog as the page of a request, whose form carries its token. */
async function drawn(displayName: string | null): Promise<string> {
  let dialog = (
    <AdministratorRemovalDialog
      action="/settings/admins/1/remove"
      backHref="/settings"
      displayName={displayName}
      email="tomas.dvorak@vednemesicnik.test"
      whatStays="Přihlásit se může dál."
    />
  )
  return (await renderInRequest(dialog)).replaceAll(NBSP, ' ')
}

describe('AdministratorRemovalDialog', () => {
  it('says what the account loses and what stays, and starts on the way back', async () => {
    let html = await drawn('Tomáš Dvořák')
    assert.match(html, /Účet hned přijde o možnost měnit Nastavení\. Přihlásit se může dál\./)
    assert.match(html, /<strong[^>]*>Tomáš Dvořák<\/strong>/)
    assert.match(html, /<form [^>]*action="\/settings\/admins\/1\/remove"/)
    assert.match(html, /<a [^>]*autofocus[^>]*>Zpět<\/a>/)
  })

  it('names somebody without a name by the address, once', async () => {
    let text = (await drawn(null)).replaceAll(/<style[^>]*>[^<]*<\/style>|<[^>]*>/g, '')
    assert.equal(text.split('tomas.dvorak@vednemesicnik.test').length, 2)
  })
})

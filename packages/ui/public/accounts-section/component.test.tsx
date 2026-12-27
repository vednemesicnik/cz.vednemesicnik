import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { MailboxCard } from '../mailbox-card/component.tsx'
import { AccountsSection } from './component.tsx'

describe('AccountsSection', () => {
  it('is a section named by its title, at the address the banner leads to', async () => {
    let html = await renderToString(
      <AccountsSection title="Účty Schůzek">
        <MailboxCard email="schuzky@vednemesicnik.test" text="Z této adresy odcházejí e-maily." />
      </AccountsSection>,
    )
    assert.match(
      html,
      /<section(?=[^>]* id="accounts")(?=[^>]*aria-labelledby="accounts-title")[^>]*>/,
    )
    assert.match(html, /<h2 [^>]*id="accounts-title"[^>]*>Účty Schůzek<\/h2>/)
    assert.match(html, /Z této adresy odcházejí e-maily\./)
  })
})

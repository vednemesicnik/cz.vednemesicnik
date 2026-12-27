import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { renderInRequest } from '../render-in-request.ts'
import { AdministratorsSection, type AdministratorsSectionProps } from './component.tsx'

const SECTION: AdministratorsSectionProps = {
  accountHint: 'Přidaný účet bude správcem.',
  addAction: '/settings/admins',
  administrators: [
    {
      addedBy: null,
      addedOn: '1. 12. 2026',
      displayName: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      isSelf: true,
    },
    {
      addedBy: 'Marie Horáková',
      addedOn: '2. 12. 2026',
      displayName: 'Tomáš Dvořák',
      email: 'tomas.dvorak@vednemesicnik.test',
      isSelf: false,
      removeHref: '/settings/admins/2/remove',
    },
  ],
  domain: 'vednemesicnik.test',
  lead: 'Správci mění Nastavení.',
}

describe('AdministratorsSection', () => {
  it('names itself, says what they may do and lists each, then the form that adds one', async () => {
    let html = await renderInRequest(<AdministratorsSection {...SECTION} />)
    assert.match(html, /<section [^>]*aria-labelledby="admins-title"/)
    assert.match(html, /<h2 [^>]*id="admins-title"[^>]*>Správci<\/h2>/)
    assert.match(html, /Správci mění Nastavení\./)
    assert.equal(html.match(/<li /g)?.length, 2)
    assert.match(html, /<form [^>]*action="\/settings\/admins"[^>]*method="post"/)
    assert.match(html, /Přidaný účet bude správcem\./)
    assert.match(html, /<input [^>]*name="kind"[^>]*type="hidden"[^>]*value="account"/)
    assert.doesNotMatch(html, /Skupinu/)
  })

  it('keeps what was typed at the field that was refused', async () => {
    let refused = { error: 'Zadejte platnou e-mailovou adresu.', value: 'tomas' }
    let html = await renderInRequest(<AdministratorsSection {...SECTION} refused={refused} />)
    assert.match(html, /Zadejte platnou e-mailovou adresu\./)
    assert.match(html, /<input (?=[^>]*name="email")(?=[^>]*value="tomas")(?=[^>]*autofocus)/)
  })
})

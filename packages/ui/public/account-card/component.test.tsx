import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccountCardAction } from '../account-card-action/component.tsx'
import { AccountCardHead } from '../account-card-head/component.tsx'
import { AccountCardHint } from '../account-card-hint/component.tsx'
import { AccountCardName } from '../account-card-name/component.tsx'
import { AccountCardText } from '../account-card-text/component.tsx'
import { AccountList } from '../account-list/component.tsx'
import { StatusTag } from '../status-tag/component.tsx'
import { AccountCard } from './component.tsx'

/** The markup without the styles and the classes. */
function bare(html: string): string {
  return html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/ class="[^"]*"/g, '')
}

describe('AccountCard', () => {
  it('draws an account with its state, and a mailbox without one', async () => {
    let html = await renderToString(
      <AccountList>
        <AccountCard>
          <AccountCardHead>
            <AccountCardName email="app@vednemesicnik.test" />
            <StatusTag tone="waiting">Nepřipojeno</StatusTag>
          </AccountCardHead>
          <AccountCardText>Připojte účet.</AccountCardText>
          <AccountCardAction>
            <button type="submit">Připojit účet</button>
          </AccountCardAction>
          <AccountCardHint>Vyberte účet aplikace.</AccountCardHint>
        </AccountCard>
        <AccountCard>
          <AccountCardHead>
            <AccountCardName email="schranka@vednemesicnik.test" />
          </AccountCardHead>
          <AccountCardText>Odtud odcházejí e-maily.</AccountCardText>
        </AccountCard>
      </AccountList>,
    )

    let markup = bare(html)
    assert.match(
      markup,
      /<span><strong>app@<\/strong><span>vednemesicnik\.test<\/span><\/span><span data-tone="waiting"/,
    )
    assert.match(
      markup,
      /<p>Připojte účet\.<\/p><div><button type="submit">Připojit účet<\/button><\/div><p>Vyberte účet aplikace\.<\/p><\/div>/,
    )
    assert.match(
      markup,
      /<div><span><strong>schranka@<\/strong><span>vednemesicnik\.test<\/span><\/span><\/div><p>Odtud/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws a name without an @ as it is', async () => {
    assert.match(
      bare(await renderToString(<AccountCardName email="app" />)),
      /<span><strong>app<\/strong><\/span>/,
    )
  })
})

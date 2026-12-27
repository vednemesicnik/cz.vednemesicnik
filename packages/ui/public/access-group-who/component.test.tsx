import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccessMeta } from '../access-meta/component.tsx'
import { AccessGroupWho } from './component.tsx'

/** What a reader is shown, without the styles and the tags. */
function shownText(html: string): string {
  return html.replaceAll(/<style[^>]*>[\s\S]*?<\/style>|<[^>]*>/g, '')
}

describe('AccessGroupWho', () => {
  it('draws the name over the address, then the further lines', async () => {
    let html = await renderToString(
      <AccessGroupWho email="vybor@vednemesicnik.test" name="Výbor spolku">
        <AccessMeta>3 odkazy</AccessMeta>
      </AccessGroupWho>,
    )
    assert.match(html, /<svg aria-hidden="true"/)
    assert.equal(shownText(html), 'Výbor spolkuvybor@vednemesicnik.test3 odkazy')
  })

  it('names a group without a name by its address, once', async () => {
    let html = await renderToString(<AccessGroupWho email="vybor@vednemesicnik.test" name={null} />)
    assert.equal(shownText(html), 'vybor@vednemesicnik.test')
  })

  it('leaves the address out where there is no group', async () => {
    let html = await renderToString(
      <AccessGroupWho email={null} name="Žádosti o účet">
        <AccessMeta>bez skupiny</AccessMeta>
      </AccessGroupWho>,
    )
    assert.equal(shownText(html), 'Žádosti o účetbez skupiny')
  })

  it('leads from the name to the page of what the group belongs to', async () => {
    let html = await renderToString(
      <AccessGroupWho email="vybor@vednemesicnik.test" href="/boards/vybor" name="Výbor" />,
    )
    assert.match(html, /<a [^>]*href="\/boards\/vybor"[^>]*>Výbor<\/a>/)
  })
})

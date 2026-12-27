import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccessAccountWho, type AccessAccountWhoProps } from './component.tsx'

const EMAIL = 'marie.horakova@vednemesicnik.test'

/** The part's text, without its tags and styles. */
async function textOf(props: AccessAccountWhoProps): Promise<string> {
  let html = await renderToString(<AccessAccountWho {...props} />)
  return html.replaceAll(/<style[^>]*>[^<]*<\/style>|<[^>]*>/g, '')
}

describe('AccessAccountWho', () => {
  it('puts the address and what the row says under the name, and marks one’s own', async () => {
    let text = await textOf({
      children: 'Účet přidán 1. 12. 2026',
      email: EMAIL,
      isSelf: true,
      name: 'Marie Horáková',
    })
    assert.match(text, /Marie Horáková\s*\(vy\)/)
    assert.match(text, /marie\.horakova@vednemesicnik\.test · Účet přidán 1\. 12\. 2026$/)
  })

  it('says the address once, in the name’s place, until the name is known', async () => {
    let text = await textOf({
      children: 'Účet přidán 1. 12. 2026',
      email: EMAIL,
      isSelf: false,
      name: null,
    })
    assert.equal(text.split(EMAIL).length, 2)
    assert.doesNotMatch(text, / · |\(vy\)/)
  })

  it('leaves the second line to the address, or out, when the row says nothing', async () => {
    assert.match(
      await textOf({ email: EMAIL, isSelf: false, name: 'Marie Horáková' }),
      /Marie Horákovámarie\.horakova@vednemesicnik\.test$/,
    )
    let text = await textOf({ email: EMAIL, isSelf: false, name: null })
    assert.equal(text.split(EMAIL).length, 2)
    assert.doesNotMatch(text, / · /)
  })
})

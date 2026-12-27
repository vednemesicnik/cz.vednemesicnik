import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { GroupAddressField } from './component.tsx'

describe('GroupAddressField', () => {
  it('asks for an address on the domain and sends it as `group`', async () => {
    let html = await renderToString(
      <GroupAddressField
        domain="vednemesicnik.test"
        hint="Sekci uvidí jen členové této skupiny."
        value="vybor@vednemesicnik.test"
      />,
    )
    let input = /<input [^>]*>/.exec(html)?.[0] ?? ''
    for (let attribute of [
      'autocapitalize="none"',
      'autocomplete="off"',
      'autocorrect="off"',
      'name="group"',
      'placeholder="skupina@vednemesicnik.test"',
      'spellcheck="false"',
      'type="email"',
      'value="vybor@vednemesicnik.test"',
    ]) {
      assert.ok(input.includes(attribute), attribute)
    }
    assert.doesNotMatch(input, /autofocus|aria-invalid/)
    assert.match(html, /Skupina Google/)
    assert.match(html, /Sekci uvidí jen členové této skupiny\./)
  })

  it('takes the focus back with the error of a refused address', async () => {
    let html = await renderToString(
      <GroupAddressField
        autofocus
        domain="vednemesicnik.test"
        error="Zadejte jinou skupinu."
        hint="Sekci uvidí jen členové této skupiny."
        value="jina@vednemesicnik.test"
      />,
    )
    assert.match(html, /<input [^>]*aria-invalid="true"/)
    assert.match(html, /<input [^>]*autofocus/)
    assert.match(html, /Zadejte jinou skupinu\./)
  })
})

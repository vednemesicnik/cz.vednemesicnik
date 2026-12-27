import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogSubject } from './component.tsx'

/** What a reader is shown, without the styles and the tags. */
function shownText(html: string): string {
  return html.replaceAll(/<style[^>]*>[\s\S]*?<\/style>|<[^>]*>/g, '')
}

describe('DialogSubject', () => {
  it('draws the name over the address', async () => {
    let html = await renderToString(
      <DialogSubject email="vybor@vednemesicnik.test" name="Výbor spolku" />,
    )
    assert.match(html, /<p class="rmxc-[^"]+"><strong>Výbor spolku<\/strong>/)
    assert.equal(shownText(html), 'Výbor spolkuvybor@vednemesicnik.test')
  })

  it('draws the address alone, in the place of the name, while no name is known', async () => {
    let html = await renderToString(<DialogSubject email="vybor@vednemesicnik.test" name={null} />)
    assert.match(html, /<strong><span/)
    assert.equal(shownText(html), 'vybor@vednemesicnik.test')
  })
})

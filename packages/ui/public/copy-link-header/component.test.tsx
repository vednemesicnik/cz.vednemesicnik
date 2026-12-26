import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CopyLinkHeader } from './component.tsx'

const URL = 'https://zadosti.vednemesicnik.test/form/account'

async function drawn() {
  let html = await renderToString(
    <CopyLinkHeader
      label="Kopírovat odkaz na formulář"
      shareAbout="odkaz na formulář"
      shareText={`O účet požádáte tady: ${URL}`}
      title="Žádosti o účet"
      url={URL}
    />,
  )
  return html.replaceAll(/<!--.*?-->/g, '')
}

describe('CopyLinkHeader', () => {
  it('draws the title and the button in a header that wraps, with a quiet status', async () => {
    let html = await drawn()
    assert.match(
      html,
      /<div data-list-header="" data-wraps="" class="[^"]+"><h1 class="[^"]+">Žádosti o účet<\/h1><div data-needs-script="" class="[^"]+"><button/,
    )
    assert.match(html, /<span class="vdm-sr-only">Kopírovat odkaz na formulář<\/span>/)
    assert.match(html, /<button[^>]* data-copy-link=""/)
    assert.match(html, /<span role="status" class="vdm-sr-only"><\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('keeps the place of Sdílet on a touch screen until the browser says whether it shares', async () => {
    let html = await drawn()
    assert.match(html, /<span data-waiting="" class="[^"]+"><button[^>]*>Sdílet/)
    assert.match(html, /@media \(hover: none\) \{[^@]*visibility: hidden/)
  })

  it('keeps the whole address for a page without a script, breaking only before a slash', async () => {
    let html = await drawn()
    assert.match(html, /https:\/\/zadosti\.vednemesicnik\.test<wbr \/>\/form<wbr \/>\/account/)
    assert.doesNotMatch(html, /data-shown=""/)
    assert.match(html, /@media \(scripting: none\) \{\s*\.rmxc-\w+ \{\s*display: flex/)
    assert.doesNotMatch(html, /Zkopírujte označený text/)
  })
})

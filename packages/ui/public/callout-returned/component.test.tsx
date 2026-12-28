import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CalloutReturned } from './component.tsx'

describe('CalloutReturned', () => {
  it('gives the text back open, under its name and with its line breaks', async () => {
    let html = await renderToString(
      <CalloutReturned label="Váš neuložený důvod">{'První <řádek>\nDruhý'}</CalloutReturned>,
    )
    assert.match(
      html,
      /<details data-callout-returned="" data-disclosure="" data-variant="quiet" open/,
    )
    assert.match(
      html,
      /<summary[^>]*><svg[^>]*><path[^>]*><\/path><\/svg><span[^>]*>Váš neuložený důvod<\/span><\/summary>/,
    )
    assert.match(html, />První &lt;řádek&gt;\nDruhý<\/p>/)
    assert.match(html, /white-space: pre-line/)
  })
})

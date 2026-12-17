import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { LinkListItem } from './component.tsx'

describe('LinkListItem', () => {
  it('draws where the link leads on a line of its own', async () => {
    let html = await renderToString(
      <LinkListItem destination="Disk Google" href="https://drive.google.com/">
        Stanovy
      </LinkListItem>,
    )
    assert.match(
      html,
      /<a href="https:\/\/drive.google.com\/"[^>]*>Stanovy<\/a><span[^>]*>Disk Google<\/span><\/li>/,
    )
    assert.doesNotMatch(html, /data-link-list-item-row/)
  })

  it('puts a badge at the end of that line', async () => {
    let html = await renderToString(
      <LinkListItem badge={<b>Sdílený</b>} destination="upraveno 1. 12. 2026" href="/guides/tahak">
        Tahák
      </LinkListItem>,
    )
    assert.match(
      html,
      /<span data-link-list-item-row="" class="[^"]+"><span[^>]*>upraveno 1\. 12\. 2026<\/span><b>Sdílený<\/b><\/span>/,
    )
  })
})

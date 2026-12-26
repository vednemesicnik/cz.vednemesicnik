import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DetailAside } from '../detail-aside/component.tsx'
import { DetailMain } from '../detail-main/component.tsx'
import { DetailLayout } from './component.tsx'

describe('DetailLayout', () => {
  it('keeps the order the page writes and seats each part in its own column when wide', async () => {
    let html = await renderToString(
      <DetailLayout>
        <DetailAside>Údaje</DetailAside>
        <DetailMain>Texty</DetailMain>
      </DetailLayout>,
    )
    assert.match(
      html,
      /<div data-detail-layout=""[^>]*><aside data-detail-aside=""[^>]*>Údaje<\/aside><div data-detail-main=""[^>]*>Texty<\/div><\/div>/,
    )
    assert.match(html, /@container \(width >= 732px\)[^@]*grid-column: 2/)
    assert.match(html, /@container \(width >= 732px\)[^@]*grid-column: 1/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

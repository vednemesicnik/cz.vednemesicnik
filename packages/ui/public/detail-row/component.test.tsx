import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DetailRowActions } from '../detail-row-actions/component.tsx'
import { DetailRowLabel } from '../detail-row-label/component.tsx'
import { DetailRowValue } from '../detail-row-value/component.tsx'
import { DetailRows } from '../detail-rows/component.tsx'
import { DetailRow } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>(?:(?!</style>)[\\s\\S])*'

describe('DetailRow', () => {
  it('draws the name, the value and the actions in the rows’ container', async () => {
    let html = await renderToString(
      <DetailRows>
        <DetailRow>
          <DetailRowLabel>Evidence</DetailRowLabel>
          <DetailRowValue>Tabulka</DetailRowValue>
          <DetailRowActions>jen pro čtení</DetailRowActions>
        </DetailRow>
      </DetailRows>,
    )
    assert.match(
      html,
      /<div data-detail-rows="" class="rmxc-[^"]+"><div data-detail-row="" class="rmxc-[^"]+"><span class="rmxc-[^"]+">Evidence<\/span><div class="rmxc-[^"]+">Tabulka<\/div><div class="rmxc-[^"]+">jen pro čtení<\/div><\/div><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('puts the name above the value in a container narrower than 480 px', async () => {
    let html = await renderToString(
      <DetailRows>
        <DetailRow>
          <DetailRowLabel>Evidence</DetailRowLabel>
          <DetailRowActions />
        </DetailRow>
      </DetailRows>,
    )
    assert.match(html, new RegExp(`${STYLE}container-type: inline-size`))
    assert.match(html, new RegExp(`${STYLE}@container \\(width < 480px\\)[^}]*grid-column: 1 / -1`))
    assert.match(html, new RegExp(`${STYLE}&:empty \\{\\s*display: none`))
  })
})

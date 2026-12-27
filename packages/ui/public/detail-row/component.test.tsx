import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DetailRowActions } from '../detail-row-actions/component.tsx'
import { DetailRowLabel } from '../detail-row-label/component.tsx'
import { DetailRowText } from '../detail-row-text/component.tsx'
import { DetailRowValue } from '../detail-row-value/component.tsx'
import { DetailRows } from '../detail-rows/component.tsx'
import { DetailRow } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>(?:(?!</style>)[\\s\\S])*'

describe('DetailRow', () => {
  it('draws a term with its value and its actions in the rows’ list', async () => {
    let html = await renderToString(
      <DetailRows>
        <DetailRow>
          <DetailRowLabel>Evidence</DetailRowLabel>
          <DetailRowValue>
            Tabulka<DetailRowText>Mění ji jen správce.</DetailRowText>
          </DetailRowValue>
          <DetailRowActions>jen pro čtení</DetailRowActions>
        </DetailRow>
      </DetailRows>,
    )
    assert.match(
      html,
      /<dl data-detail-rows="" class="rmxc-[^"]+"><div data-detail-row="" class="rmxc-[^"]+"><dt class="rmxc-[^"]+">Evidence<\/dt><dd class="rmxc-[^"]+">Tabulka<span class="rmxc-[^"]+">Mění ji jen správce\.<\/span><\/dd><dd class="rmxc-[^"]+">jen pro čtení<\/dd><\/div><\/dl>/,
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

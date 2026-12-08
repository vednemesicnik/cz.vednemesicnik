import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DetailSectionActions } from '../detail-section-actions/component.tsx'
import { DetailSectionHead } from '../detail-section-head/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { HeadingCount } from '../heading-count/component.tsx'
import { DetailSection } from './component.tsx'

describe('DetailSection', () => {
  it('draws a section named by its title, with its count and actions in the head', async () => {
    let html = await renderToString(
      <DetailSection aria-labelledby="groups-title">
        <DetailSectionHead>
          <DetailSectionTitle id="groups-title">
            Skupiny obrazových děl
            <HeadingCount>2</HeadingCount>
          </DetailSectionTitle>
          <DetailSectionActions>Nová skupina</DetailSectionActions>
        </DetailSectionHead>
      </DetailSection>,
    )
    assert.match(
      html,
      /<section aria-labelledby="groups-title" class="rmxc-[^"]+"><div data-detail-section-head="" class="rmxc-[^"]+"><h2 id="groups-title" class="rmxc-[^"]+">Skupiny obrazových děl <span class="rmxc-[^"]+">2<\/span><\/h2><div class="rmxc-[^"]+">Nová skupina<\/div><\/div><\/section>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('writes a count of nothing, and puts a space before every count', async () => {
    let html = await renderToString(
      <DetailSectionTitle>
        Čeká na korekturu
        <HeadingCount>{0}</HeadingCount>
      </DetailSectionTitle>,
    )
    assert.match(html, />Čeká na korekturu <span class="rmxc-[^"]+">0<\/span><\/h2>/)
  })

  it('lets the head wrap and the heading take focus', async () => {
    let html = await renderToString(
      <DetailSectionHead>
        <DetailSectionTitle isFocused>Články</DetailSectionTitle>
      </DetailSectionHead>,
    )
    assert.match(html, /<h2 autofocus tabindex="-1"/i)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*flex-wrap: wrap/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: var\(--font-size-md\)/)
  })
})

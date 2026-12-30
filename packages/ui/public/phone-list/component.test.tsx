import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenu } from '../action-menu/component.tsx'
import { ButtonLink } from '../button-link/component.tsx'
import { ByWidth } from '../by-width/component.tsx'
import { PhoneRow } from '../phone-row/component.tsx'
import { PhoneRowAbout } from '../phone-row-about/component.tsx'
import { PhoneRowActions } from '../phone-row-actions/component.tsx'
import { PhoneRowFact } from '../phone-row-fact/component.tsx'
import { PhoneRowFoot } from '../phone-row-foot/component.tsx'
import { PhoneRowHead } from '../phone-row-head/component.tsx'
import { PhoneRowLate } from '../phone-row-late/component.tsx'
import { PhoneRowTitle } from '../phone-row-title/component.tsx'
import { PhoneRowValue } from '../phone-row-value/component.tsx'
import { StatusTag } from '../status-tag/component.tsx'
import { PhoneList } from './component.tsx'

describe('PhoneList', () => {
  it('draws a row as an item with one link, its amount, its facts and its actions last', async () => {
    let html = await renderToString(
      <PhoneList aria-label="Zásilky">
        <PhoneRow>
          <PhoneRowHead>
            <PhoneRowTitle href="/parcels/7">
              Balík<span class="vdm-sr-only"> 7</span>
            </PhoneRowTitle>
            <PhoneRowValue>120,00 Kč</PhoneRowValue>
          </PhoneRowHead>
          <PhoneRowFoot>
            <PhoneRowAbout>
              <StatusTag detail="3 dny" tone="running">
                Na cestě
              </StatusTag>
              <PhoneRowLate>2 dny po termínu</PhoneRowLate>
              <PhoneRowFact>doručit 3. 12.</PhoneRowFact>
            </PhoneRowAbout>
            <PhoneRowActions>
              <ButtonLink href="/parcels/7/move" size="sm" variant="outline">
                Přesunout
              </ButtonLink>
              <ActionMenu items={[]} label="Další akce Balík 7" size="sm" />
            </PhoneRowActions>
          </PhoneRowFoot>
        </PhoneRow>
      </PhoneList>,
    )

    assert.match(html, /<ul aria-label="Zásilky" data-phone-list="" /)
    assert.match(html, /<li data-phone-row="" /)
    assert.match(
      html,
      /<a href="\/parcels\/7" [^>]*>Balík<span class="vdm-sr-only"> 7<\/span><\/a>/,
    )
    assert.match(html, /data-phone-row-about="" [^>]*><span data-tone="running"/)
    assert.ok(html.indexOf('/parcels/7"') < html.indexOf('data-phone-row-actions=""'))
    assert.doesNotMatch(html, /<li data-muted|class="[^"]*vdm-(?!sr-only)/)
  })

  it('marks a row out of play', async () => {
    let html = await renderToString(
      <PhoneList>
        <PhoneRow isMuted>Zrušená</PhoneRow>
      </PhoneList>,
    )

    assert.match(html, /<li data-muted="" data-phone-row=""/)
  })

  it('stands in for its table inside a block of its own', async () => {
    let html = await renderToString(<ByWidth isBlock narrow={<ul />} wide={<table />} />)

    assert.match(
      html,
      /<\/head><div class="[^"]+"><table><\/table><\/div><div class="[^"]+"><ul><\/ul><\/div>/,
    )
  })
})

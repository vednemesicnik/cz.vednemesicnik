import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PanelBrand } from '../panel-brand/component.tsx'
import { PanelFoot } from '../panel-foot/component.tsx'
import { PanelItem } from '../panel-item/component.tsx'
import { PanelNav } from '../panel-nav/component.tsx'
import { PanelSeparator } from '../panel-separator/component.tsx'
import { PanelUser } from '../panel-user/component.tsx'
import { Panel } from './component.tsx'

function drawPanel(isMenu: boolean) {
  return renderToString(
    <Panel isMenu={isMenu}>
      <PanelBrand>Publikace</PanelBrand>
      <PanelNav>
        <PanelItem href="/" isActive>
          Vydání
        </PanelItem>
        <PanelItem count={3} href="/review" isActive={false}>
          Ke kontrole
        </PanelItem>
        <PanelItem count={0} href="/proofreading" isActive={false}>
          Korektura
        </PanelItem>
        <PanelSeparator />
        <PanelItem href="/settings" isActive={false}>
          Nastavení
        </PanelItem>
      </PanelNav>
      <PanelFoot>
        <PanelUser displayName="Marie Horáková" email="marie@vednemesicnik.test" />
      </PanelFoot>
    </Panel>,
  )
}

describe('Panel', () => {
  it('draws the panel with its own styles and no class of the design system', async () => {
    let html = await drawPanel(false)
    assert.match(html, /<aside aria-label="Panel aplikace" data-panel="" class="rmxc-[^"]+">/)
    assert.match(html, /<nav aria-label="Sekce aplikace" class="rmxc-[^"]+">/)
    assert.match(html, /<span role="separator" class="rmxc-[^"]+"><\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('marks the menu, which its parts read', async () => {
    let html = await drawPanel(true)
    assert.match(html, /<aside aria-label="Panel aplikace" data-menu="" data-panel=""/)
    assert.match(html, /<form method="dialog" class="rmxc-[^"]+">/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-panel\]\[data-menu\] & \{/)

    let column = await drawPanel(false)
    assert.doesNotMatch(column, /data-menu=/)
    assert.doesNotMatch(column, /method="dialog"/)
  })

  it('marks the active section and the ones that count', async () => {
    let html = await drawPanel(false)
    assert.match(html, /<a aria-current="page" href="\/" class="rmxc-[^"]+">Vydání<\/a>/)
    assert.match(
      html,
      /<a data-count="3" href="\/review" class="rmxc-[^"]+">Ke kontrole<span class="rmxc-[^"]+">3<\/span><\/a>/,
    )
    assert.match(html, /<a data-count="0" href="\/proofreading" class="rmxc-[^"]+">Korektura<\/a>/)
    assert.match(html, /<a href="\/settings" class="rmxc-[^"]+">Nastavení<\/a>/)
  })

  it('names the signed-in person in the foot', async () => {
    let html = await drawPanel(false)
    assert.match(
      html,
      />Marie Horáková<\/span><span class="rmxc-[^"]+">marie@vednemesicnik\.test<\/span>/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*-webkit-line-clamp: 2/)
  })
})

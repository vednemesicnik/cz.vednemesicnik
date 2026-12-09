import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccessAddress } from '../access-address/component.tsx'
import { AccessEnd } from '../access-end/component.tsx'
import { AccessGroupIcon } from '../access-group-icon/component.tsx'
import { AccessHeading } from '../access-heading/component.tsx'
import { AccessLead } from '../access-lead/component.tsx'
import { AccessList } from '../access-list/component.tsx'
import { AccessMeta } from '../access-meta/component.tsx'
import { AccessName } from '../access-name/component.tsx'
import { AccessText } from '../access-text/component.tsx'
import { AccessWho } from '../access-who/component.tsx'
import { AccessYou } from '../access-you/component.tsx'
import { AccessRow } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>(?:(?!</style>)[\\s\\S])*'

describe('AccessRow', () => {
  it('draws a group as a list item: the icon, the name over the address, the action', async () => {
    let html = await renderToString(
      <AccessList>
        <AccessRow>
          <AccessWho>
            <AccessGroupIcon />
            <AccessText>
              <AccessName>Výbor spolku</AccessName>
              <AccessMeta>
                <AccessAddress email="vybor@vednemesicnik.test" />
              </AccessMeta>
            </AccessText>
          </AccessWho>
          <AccessEnd>Odebrat</AccessEnd>
        </AccessRow>
      </AccessList>,
    )

    assert.match(html, /<ul class="rmxc-[^"]+"><li class="rmxc-[^"]+">/)
    assert.match(html, /<svg aria-hidden="true"/)
    assert.match(html, />Výbor spolku<\/span>/)
    assert.match(html, />vybor<wbr ?\/?>@vednemesicnik\.test<\/span>/)
    assert.match(html, />Odebrat<\/span><\/li><\/ul>/)
    assert.match(html, new RegExp(`${STYLE}list-style: none`))
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks the person’s own row with (vy) after the name', async () => {
    let html = await renderToString(
      <AccessName>
        Marie Horáková
        <AccessYou />
      </AccessName>,
    )
    assert.match(html, /Marie Horáková <span class="rmxc-[^"]+">\(vy\)<\/span>/)
  })

  it('writes an address without an @ as it is', async () => {
    let html = await renderToString(<AccessAddress email="vybor" />)
    assert.equal(html, 'vybor')
  })

  it('sets the lead 2 px under the heading it follows', async () => {
    let html = await renderToString(
      <>
        <AccessHeading>Správci</AccessHeading>
        <AccessLead>Správci mění Nastavení.</AccessLead>
      </>,
    )
    assert.match(html, /<h3 data-access-heading="" class="rmxc-[^"]+">Správci<\/h3><p /)
    assert.match(
      html,
      new RegExp(`${STYLE}\\[data-access-heading\\] \\+ [^{]*\\{[^}]*margin-top: 2px`),
    )
  })
})

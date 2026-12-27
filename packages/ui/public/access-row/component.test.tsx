import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccessEnd } from '../access-end/component.tsx'
import { AccessGroupIcon } from '../access-group-icon/component.tsx'
import { AccessHeading } from '../access-heading/component.tsx'
import { AccessLead } from '../access-lead/component.tsx'
import { AccessList } from '../access-list/component.tsx'
import { AccessMeta } from '../access-meta/component.tsx'
import { AccessName } from '../access-name/component.tsx'
import { AccessNote } from '../access-note/component.tsx'
import { AccessText } from '../access-text/component.tsx'
import { AccessWho } from '../access-who/component.tsx'
import { AccessYou } from '../access-you/component.tsx'
import { EmailAddress } from '../email-address/component.tsx'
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
                <EmailAddress email="vybor@vednemesicnik.test" />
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
    assert.match(html, />vybor<wbr ?\/?><span class="rmxc-[^"]+">@vednemesicnik<wbr ?\/?>\.test</)
    assert.match(html, />Odebrat<\/div><\/li><\/ul>/)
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

  it('wraps a row with a note that shows, the note on a line of its own', async () => {
    let html = await renderToString(
      <AccessRow>
        <AccessWho>
          <AccessGroupIcon />
        </AccessWho>
        <AccessEnd>Upravit</AccessEnd>
        <AccessNote>Skupinu služba nezná.</AccessNote>
      </AccessRow>,
    )

    assert.match(
      html,
      /<div data-access-note="" class="rmxc-[^"]+">Skupinu služba nezná\.<\/div><\/li>/,
    )
    assert.match(html, /<span data-access-who="" class="rmxc-[^"]+">/)
    assert.match(
      html,
      new RegExp(
        `${STYLE}:has\\(> \\[data-access-note\\]:not\\(\\[hidden\\]\\)\\)[^{]*\\{[^}]*flex-wrap: wrap`,
      ),
    )
    assert.match(
      html,
      new RegExp(
        `${STYLE}:has\\(~ \\[data-access-note\\]:not\\(\\[hidden\\]\\)\\)[^{]*\\{[^}]*flex-basis: 0`,
      ),
    )
    assert.match(html, new RegExp(`${STYLE}padding-inline-start: 42px`))
  })

  it('stacks the buttons of a list that asks for it, measured by the list', async () => {
    let row = (
      <AccessRow>
        <AccessWho>
          <AccessGroupIcon />
        </AccessWho>
        <AccessEnd>
          <a href="/settings/boards/vybor/edit">Upravit</a>
        </AccessEnd>
      </AccessRow>
    )
    let stacked = await renderToString(<AccessList stacksActions>{row}</AccessList>)
    assert.match(stacked, /<ul data-stacks-actions="" class="rmxc-[^"]+">/)
    assert.match(stacked, /<div data-access-end="" class="rmxc-[^"]+">/)
    assert.match(stacked, new RegExp(`${STYLE}container: access-list / inline-size`))
    assert.match(
      stacked,
      new RegExp(`${STYLE}@container access-list \\(width < 480px\\)[^}]*flex-wrap: wrap`),
    )
    for (let part of [
      '\\[data-access-end\\] > :is\\(a, button, form\\)\\)[^{]*\\{[^}]*flex-wrap',
      '\\[data-access-end\\] > :is\\(a, button, form\\)\\)[^{]*\\{[^}]*flex-basis: 100%',
      ':has\\(> :is\\(a, button, form\\)\\)[^{]*\\{[^}]*margin-inline-start: 26px',
    ]) {
      assert.match(stacked, new RegExp(`${STYLE}${part}`))
    }
    assert.doesNotMatch(await renderToString(<AccessList>{row}</AccessList>), /<ul data-stacks/)
  })
})

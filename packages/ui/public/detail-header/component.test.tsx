import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenuGroup } from '../action-menu-group/component.tsx'
import { ActionMenu } from '../action-menu/component.tsx'
import { Button } from '../button/component.tsx'
import { ByWidth } from '../by-width/component.tsx'
import { DetailHeaderAbout } from '../detail-header-about/component.tsx'
import { DetailHeaderActions } from '../detail-header-actions/component.tsx'
import { DetailHeaderFacts } from '../detail-header-facts/component.tsx'
import { DetailHeaderNote } from '../detail-header-note/component.tsx'
import { PageTitle } from '../page-title/component.tsx'
import { StatusTag } from '../status-tag/component.tsx'
import { DetailHeader } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>[^<]*'
const WIDE = '@container detail-header \\(width >= 732px\\) \\{'

describe('DetailHeader', () => {
  it('draws a title and its state in what the header says of the record', async () => {
    let html = await renderToString(
      <DetailHeader>
        <DetailHeaderAbout>
          <PageTitle>Jana Nováková</PageTitle>
          <StatusTag detail="od 30. 11. 2026" tone="waiting">
            Čeká
          </StatusTag>
        </DetailHeaderAbout>
      </DetailHeader>,
    )
    assert.match(
      html,
      /<header data-detail-header="" class="rmxc-[^"]+"><div data-detail-header-about="" class="rmxc-[^"]+"><h1 class="rmxc-[^"]+">Jana Nováková<\/h1><span data-tone="waiting"/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('is the container its parts read, and lies over the page while its menu is open', async () => {
    let html = await renderToString(<DetailHeader />)
    assert.match(html, new RegExp(`${STYLE}container: detail-header / inline-size`))
    assert.match(
      html,
      /&:has\(\[data-action-menu\]\[open\]\) \{[^}]*position: relative;[^}]*z-index: var\(--z-nav-dropdown\)/,
    )
  })

  it('leaves the title room beside the actions from 732 px, and beside a lone `⋯` always', async () => {
    let html = await renderToString(<DetailHeaderAbout />)
    assert.match(html, new RegExp(`${STYLE}flex: 1 1 100%`))
    assert.match(html, new RegExp(`${WIDE}[^}]*flex-basis: 0;[^}]*min-width: 280px`))
    assert.match(
      html,
      /\[data-detail-header\]:has\(> \[data-detail-header-actions\] > :only-child > \[data-action-menu\]\) > & \{[^}]*flex-basis: 0/,
    )
  })

  it('draws a lone `⋯` as the only child of the actions, as those rules look for it', async () => {
    let html = await renderToString(
      <DetailHeaderActions>
        <ActionMenu items={[{ href: '/', label: 'Otevřít' }]} label="Další akce" size="md" />
      </DetailHeaderActions>,
    )
    assert.match(
      html,
      /<div data-detail-header-actions="" class="rmxc-[^"]+">(<!--[^>]*-->)*<span class="rmxc-[^"]+"><details data-action-menu=""((?!<\/details>).)*<\/details><span [^>]+><\/span><\/span>(<!--[^>]*-->)*<\/div>/,
    )
  })

  it('puts the actions at the end of the row from 732 px', async () => {
    let html = await renderToString(
      <DetailHeaderActions aria-label="Akce">
        <Button>Vystavit…</Button>
      </DetailHeaderActions>,
    )
    assert.match(html, /<div aria-label="Akce" data-detail-header-actions=""/)
    assert.match(html, new RegExp(`${WIDE}[^}]*justify-content: flex-end`))
  })

  it('opens the menu of a group from the end of a wide row', async () => {
    let html = await renderToString(
      <DetailHeaderActions>
        <ActionMenuGroup>
          <Button variant="outline">Náhled</Button>
          <ActionMenu
            items={[{ href: '/', label: 'Otevřít' }]}
            label="Další akce"
            opensFrom="group"
            size="md"
          />
        </ActionMenuGroup>
      </DetailHeaderActions>,
    )
    assert.match(
      html,
      new RegExp(
        `${WIDE}\\s*\\.rmxc-[a-z0-9]+ \\{\\s*\\[data-detail-header-actions\\] &\\[data-from="group"\\] \\{[^}]*--vdm-menu-edge: end;[^}]*left: auto;[^}]*right: 0`,
      ),
    )
  })

  it('keeps the line of facts as high empty as filled', async () => {
    let html = await renderToString(<DetailHeaderFacts role="status" />)
    assert.match(html, /<p role="status" data-detail-header-facts="" class="rmxc-[^"]+"><\/p>/)
    assert.match(html, new RegExp(`${STYLE}min-height: 1lh`))
  })

  it('says on the same line that a save failed', async () => {
    let html = await renderToString(<DetailHeaderFacts isError>Neuložilo se.</DetailHeaderFacts>)
    assert.match(html, /<p data-detail-header-facts="" data-error="" class=/)
    assert.match(html, /&\[data-error\] \{[^}]*color: var\(--error-text\)/)
  })

  it('says who can act where a role cannot', async () => {
    let html = await renderToString(
      <DetailHeaderNote>Publikovat může Koordinátor.</DetailHeaderNote>,
    )
    assert.match(
      html,
      /<p data-detail-header-note="" class="rmxc-[^"]+">Publikovat může Koordinátor\.<\/p>/,
    )
  })

  it('lays the state out also where the page wraps it', async () => {
    let html = await renderToString(
      <DetailHeaderAbout>
        <ByWidth
          narrow={<StatusTag tone="running">Hlasuje se</StatusTag>}
          wide={<StatusTag tone="running">Hlasuje se</StatusTag>}
        />
      </DetailHeaderAbout>,
    )
    assert.match(
      html,
      /\[data-detail-header-about\] & \{[^}]*align-items: center;[^}]*flex-direction: row/,
    )
  })
})

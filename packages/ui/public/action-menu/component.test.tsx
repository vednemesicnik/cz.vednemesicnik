import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenuGroup } from '../action-menu-group/component.tsx'
import { ActionMenu } from './component.tsx'

describe('ActionMenu', () => {
  it('draws a closed `⋯` named for its row, styled by the button and its own root', async () => {
    let html = await renderToString(
      <ActionMenu
        items={[{ href: 'https://docs.external.test/d/1', label: 'Otevřít v Google Docs' }]}
        label="Další akce VDM_2026_5"
      />,
    )
    assert.match(html, /<details data-action-menu="" class="rmxc-[^"]+">/)
    assert.match(
      html,
      /<summary aria-label="Další akce VDM_2026_5" data-size="sm" data-tone="neutral" data-variant="outline" class="rmxc-[^"]+">⋯<\/summary>/,
    )
    assert.doesNotMatch(html, /<details[^>]* open/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*\[data-action-menu\] > & \{[^}]*width: 40px;[^}]*&\[data-size="sm"\] \{[^}]*width: 30px/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('draws the menu inside the `<details>`, below `⋯`, so it opens without the runtime', async () => {
    let html = await renderToString(
      <ActionMenu
        items={[{ href: '/issues/new', isSameTab: true, label: 'Nové vydání' }]}
        label="Další akce"
      />,
    )
    assert.match(html, /<\/summary><div class="rmxc-[^"]+"><a href="\/issues\/new"/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*position: absolute;[^<]*right: 0;[^<]*top: calc\(100% \+ 6px\)/,
    )
    /* The announcement of a copy stays outside, where a closed `<details>` hides nothing. */
    assert.match(html, /<\/details><span role="status" class="vdm-sr-only">/)
  })

  it('starts at the left edge of the group it ends, in the size of its buttons', async () => {
    let html = await renderToString(
      <ActionMenuGroup>
        <ActionMenu
          items={[{ href: '/issues/new', isSameTab: true, label: 'Nové vydání' }]}
          label="Další akce"
          opensFrom="group"
          size="md"
        />
      </ActionMenuGroup>,
    )
    assert.match(html, /<summary (?=[^>]*data-size="md")/)
    assert.match(html, /<span data-action-menu-group=""/)
    assert.match(html, /<details data-action-menu="" data-from="group"/)
    assert.match(html, /<\/summary><div data-from="group"/)
    assert.match(html, /&\[data-from="group"\] \{[^}]*position: static/)
    assert.match(
      html,
      /&\[data-from="group"\] \{[^}]*left: 0;[^}]*min-width: 100%;[^}]*right: auto/,
    )
  })

  it('leaves the window where it is for an action that says so', async () => {
    let item = { action: '/newsroom/7/state', csrfToken: 'token', label: 'Označit' }
    let kept = await renderToString(
      <ActionMenu items={[{ ...item, keepsScroll: true }]} label="Další akce" />,
    )
    assert.match(kept, /<form (?=[^>]*data-rmx-reset-scroll="false")/)
    let reset = await renderToString(<ActionMenu items={[item]} label="Další akce" />)
    assert.doesNotMatch(reset, /<form (?=[^>]*data-rmx-reset-scroll)/)
  })

  it('sends an action with its hidden fields and marks an item that takes something away', async () => {
    let html = await renderToString(
      <ActionMenu
        items={[
          {
            action: '/settings/accounts/7/admin',
            csrfToken: 'token',
            fields: { isAdmin: '1' },
            label: 'Nastavit jako správce',
          },
          { isSeparator: true },
          {
            href: '/settings/accounts/7/remove',
            isDocument: true,
            label: 'Odebrat…',
            tone: 'danger',
          },
        ]}
        label="Další akce"
      />,
    )
    assert.match(
      html,
      /<form action="\/settings\/accounts\/7\/admin" method="post"><input name="_csrf" type="hidden" value="token" \/><input name="isAdmin" type="hidden" value="1" \/><button type="submit" class="rmxc-[^"]+">Nastavit jako správce<\/button><\/form>/,
    )
    assert.match(
      html,
      /<a data-rmx-document="" data-tone="danger" href="\/settings\/accounts\/7\/remove" class="rmxc-[^"]+">Odebrat…<\/a>/,
    )
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&\[data-tone="danger"\] \{[^}]*color: var\(--error-text\)/,
    )
  })

  it('opens a panel elsewhere on the page by the browser, before the runtime takes it over', async () => {
    let html = await renderToString(
      <ActionMenu
        items={[{ label: 'Upravit interní poznámku', popoverId: 'note-14' }]}
        label="Další akce"
      />,
    )
    assert.match(
      html,
      /<button popovertarget="note-14" type="button" class="rmxc-[^"]+">Upravit interní poznámku</,
    )
  })

  it('draws nothing without an item', async () => {
    let html = await renderToString(<ActionMenu items={[]} label="Další akce" />)
    assert.doesNotMatch(html, /data-action-menu/)
  })

  it('leaves the surface to the mouse and draws a ring for the keyboard', async () => {
    let html = await renderToString(
      <ActionMenu items={[{ href: '/', label: 'Otevřít' }]} label="Další akce" />,
    )
    assert.match(html, /&:hover \{[^}]*background-color: var\(--bg-tertiary\)/)
    assert.match(html, /&:focus-visible \{[^}]*box-shadow: var\(--focus-shadow\)[^}]*z-index: 1/)
    assert.match(
      html,
      /&\[data-tone="danger"\]:focus-visible \{[^}]*box-shadow: var\(--focus-shadow-danger\)/,
    )
  })
})

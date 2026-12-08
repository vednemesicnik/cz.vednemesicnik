import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { EmptyStateText } from '../empty-state-text/component.tsx'
import { EmptyStateTitle } from '../empty-state-title/component.tsx'
import { EmptyState } from './component.tsx'

describe('EmptyState', () => {
  it('draws its title and its text, marked for the rules between them', async () => {
    let html = await renderToString(
      <EmptyState>
        <EmptyStateTitle>Zatím tu nic není</EmptyStateTitle>
        <EmptyStateText>Založte první vydání.</EmptyStateText>
      </EmptyState>,
    )
    assert.match(
      html,
      /<div data-empty-state="" class="rmxc-[^"]+"><p class="rmxc-[^"]+">Zatím tu nic není<\/p><p data-empty-state-text="" class="rmxc-[^"]+">Založte první vydání\.<\/p><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('takes the margin off its last part, and off a title with no text after it', async () => {
    let html = await renderToString(
      <EmptyState>
        <EmptyStateTitle>Prázdné</EmptyStateTitle>
        <EmptyStateText>Nic.</EmptyStateText>
      </EmptyState>,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-empty-state\] > &:last-child/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&:not\(:has\(\+ \[data-empty-state-text\]\)\)/,
    )
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AccessHeading } from '../access-heading/component.tsx'
import { AccessLead } from '../access-lead/component.tsx'
import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { JobsSummary } from '../jobs-summary/component.tsx'
import { PageTitle } from '../page-title/component.tsx'
import { SettingsListHead } from '../settings-list-head/component.tsx'
import { Settings } from './component.tsx'

describe('Settings', () => {
  it('draws the title and the sections straight in its column, each named by its heading', async () => {
    let html = await renderToString(
      <Settings>
        <PageTitle>Nastavení</PageTitle>
        <DetailSection titleId="access-title">
          <DetailSectionTitle>Přístup</DetailSectionTitle>
        </DetailSection>
        <JobsSummary href="/settings/jobs" parts={[{ isName: false, text: '2 úlohy' }]} />
      </Settings>,
    )

    assert.match(
      html,
      /<div data-settings="" class="[^"]+"><h1 [^>]*>Nastavení<\/h1><section aria-labelledby="access-title" [^>]*><h2 id="access-title" [^>]*>Přístup<\/h2><\/section><section aria-labelledby="([^"]+)" [^>]*><div [^>]*><h2 id="\1" [^>]*>Úlohy na pozadí<\/h2>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('is 640 px wide at most, and sets a section off by a hairline only inside itself', async () => {
    let html = await renderToString(
      <Settings>
        <DetailSection>
          <DetailSectionTitle>Přístup</DetailSectionTitle>
        </DetailSection>
      </Settings>,
    )

    assert.match(html, /max-width: var\(--editor-main-width\)/)
    assert.match(
      html,
      /\[data-settings\] > & \{\s*border-top: 1px solid var\(--border\);\s*padding-top: 24px;\s*\}/,
    )
  })

  it('takes the attributes of its element', async () => {
    let html = await renderToString(<Settings id="settings" />)
    assert.match(html, /<div id="settings" data-settings=""/)
  })
})

describe('SettingsListHead', () => {
  it('holds the heading of a list with its lead, 8 px further from what is above', async () => {
    let html = await renderToString(
      <SettingsListHead>
        <AccessHeading>Správci</AccessHeading>
        <AccessLead>Správci mění Nastavení.</AccessLead>
      </SettingsListHead>,
    )
    assert.match(
      html,
      /<hgroup class="[^"]+"><h3 [^>]*>Správci<\/h3><p [^>]*>Správci mění Nastavení\.<\/p><\/hgroup>/,
    )
    assert.match(html, /padding-top: 8px/)
  })
})

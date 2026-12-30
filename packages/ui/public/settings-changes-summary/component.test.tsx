import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SettingsChangesSummary } from './component.tsx'

describe('SettingsChangesSummary', () => {
  it('says the latest change and leads to all of them', async () => {
    let html = await renderToString(
      <SettingsChangesSummary
        href="/settings/changes"
        time="12. 12. 2026, 10:05"
        who={{ email: null, name: 'Jana Součková' }}
      />,
    )
    assert.match(html, /<h2[^>]*>Změny Nastavení<\/h2>/)
    assert.match(html, /<a [^>]*href="\/settings\/changes"[^>]*>Zobrazit změny<\/a>/)
    assert.match(html, /Poslední změna 12\. 12\. 2026, 10:05 · Jana Součková/)
  })
})

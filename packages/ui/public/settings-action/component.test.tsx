import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SettingsAction } from './component.tsx'

describe('SettingsAction', () => {
  it('shows one word, names its thing to a screen reader and loads a whole page', async () => {
    let html = await renderToString(
      <SettingsAction href="/settings/sections/1/edit" thing="sekci Redakce">
        Upravit
      </SettingsAction>,
    )
    assert.match(html, /<a [^>]*href="\/settings\/sections\/1\/edit"/)
    assert.match(html, /<a [^>]*data-rmx-document/)
    assert.match(html, /<a [^>]*data-size="sm"[^>]*data-variant="ghost"/)
    assert.match(html, />Upravit<span class="vdm-sr-only"> sekci Redakce<\/span><\/a>/)
  })

  it('is outlined where the value is missing', async () => {
    let html = await renderToString(
      <SettingsAction href="/settings/calendar" thing="kalendář spolku" variant="outline">
        Vybrat
      </SettingsAction>,
    )
    assert.match(html, /<a [^>]*data-variant="outline"/)
  })
})

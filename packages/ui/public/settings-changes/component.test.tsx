import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SettingsChanges, type SettingsChangeView } from './component.tsx'

const CHANGE: SettingsChangeView = {
  id: 'first',
  line: 'Změněn text upomínky',
  more: { summary: 'Předchozí znění', text: 'Zaplaťte prosím.' },
  time: '12. 12. 2026, 10:05',
  who: { email: null, name: 'Jana Součková' },
}

describe('SettingsChanges', () => {
  it('draws the changed sections alone, each change with its time and its person', async () => {
    let html = await renderToString(
      <SettingsChanges
        sections={[
          { changes: [], title: 'Přístup' },
          { changes: [CHANGE], title: 'Vystavování faktur' },
        ]}
        settingsHref="/settings"
      />,
    )
    assert.match(html, /<h1[^>]*>Změny Nastavení<\/h1>/)
    assert.match(html, /<h2[^>]*>Vystavování faktur<\/h2>/)
    assert.doesNotMatch(html, /Přístup/)
    assert.match(html, /12\. 12\. 2026, 10:05/)
    assert.match(html, /Změněn text upomínky/)
    assert.match(html, /<details[^>]*>.*Předchozí znění.*Zaplaťte prosím\./s)
    assert.match(html, /· Jana Součková/)
    assert.match(html, /Záznamy nejde smazat\./)
  })

  it('draws what happened to a change later as its second line', async () => {
    let html = await renderToString(
      <SettingsChanges
        sections={[
          { changes: [{ ...CHANGE, detail: 'Později jinak.' }], title: 'Vystavování faktur' },
        ]}
        settingsHref="/settings"
      />,
    )
    assert.match(html, /<span[^>]*data-history-detail=""[^>]*>Později jinak\.<\/span>/)
  })

  it('says so before the first change, with nothing that could be erased', async () => {
    let html = await renderToString(
      <SettingsChanges sections={[{ changes: [], title: 'Přístup' }]} settingsHref="/settings" />,
    )
    assert.match(html, /Zatím tu nejsou žádné záznamy\./)
    assert.doesNotMatch(html, /Záznamy nejde smazat|Přístup/)
  })
})

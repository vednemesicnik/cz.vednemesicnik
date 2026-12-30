import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SettingsAccountLine } from './component.tsx'

describe('SettingsAccountLine', () => {
  it('says which account was connected', async () => {
    let html = await renderToString(<SettingsAccountLine email="aplikace@vednemesicnik.test" />)
    assert.equal(
      html.replace(/<style.*?<\/style>|<[^>]*>/gs, ''),
      'Připojen účet aplikace@vednemesicnik.test',
    )
  })
})

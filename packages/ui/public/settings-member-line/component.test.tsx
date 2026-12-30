import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SettingsMemberLine, type SettingsMemberLineProps } from './component.tsx'

async function textOf(props: SettingsMemberLineProps): Promise<string> {
  let html = await renderToString(<SettingsMemberLine {...props} />)
  return html.replace(/<style.*?<\/style>|<[^>]*>/gs, '')
}

describe('SettingsMemberLine', () => {
  it('says who or what was added to a list or taken off it', async () => {
    assert.equal(
      await textOf({
        member: { gender: 'feminine', noun: 'skupina' },
        newValue: 'vybor@vednemesicnik.test',
        oldValue: null,
      }),
      'Přidána skupina vybor@vednemesicnik.test',
    )
    assert.equal(
      await textOf({
        member: { gender: 'masculine', noun: 'správce' },
        newValue: null,
        oldValue: 'jana@vednemesicnik.test',
      }),
      'Odebrán správce jana@vednemesicnik.test',
    )
  })
})

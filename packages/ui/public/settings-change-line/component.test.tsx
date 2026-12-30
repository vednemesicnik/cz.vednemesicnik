import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SettingsChangeLine, type SettingsChangeLineProps } from './component.tsx'

async function textOf(props: SettingsChangeLineProps): Promise<string> {
  let html = await renderToString(<SettingsChangeLine {...props} />)
  return html.replace(/<style.*?<\/style>|<[^>]*>/gs, '')
}

describe('SettingsChangeLine', () => {
  it('says what was set, changed or removed, in the gender of the field', async () => {
    let field = { gender: 'masculine', noun: 'bankovní účet' } as const
    assert.equal(
      await textOf({ field, newValue: 'nový', oldValue: null }),
      'Nastaven bankovní účet: nový',
    )
    assert.equal(
      await textOf({ field, newValue: 'nový', oldValue: 'starý' }),
      'Změněn bankovní účet: starý → nový',
    )
    assert.equal(
      await textOf({
        field: { gender: 'feminine', noun: 'skupina' },
        newValue: null,
        oldValue: 'stará',
      }),
      'Odebrána skupina: stará',
    )
  })

  it('ties a one-letter word of the field and leaves the values as they were stored', async () => {
    let field = { gender: 'feminine', noun: 'poznámka o dani' } as const
    assert.equal(
      await textOf({ field, newValue: 'v ceně', oldValue: null }),
      'Nastavena poznámka o\u00a0dani: v ceně',
    )
  })

  it('only names a long text', async () => {
    let field = { gender: 'feminine', isLongText: true, noun: 'poznámka' } as const
    assert.equal(await textOf({ field, newValue: 'nová', oldValue: 'stará' }), 'Změněna poznámka')
    assert.equal(await textOf({ field, newValue: null, oldValue: 'stará' }), 'Odebrána poznámka')
  })

  it('lets an address break at its @, and copies it whole', async () => {
    let field = { gender: 'feminine', isAddress: true, noun: 'skupina' } as const
    let change = { field, newValue: 'ucty@vednemesicnik.test', oldValue: null }
    let html = await renderToString(<SettingsChangeLine {...change} />)
    assert.match(html, /ucty<wbr \/>/)
    assert.equal(await textOf(change), 'Nastavena skupina: ucty@vednemesicnik.test')
  })
})

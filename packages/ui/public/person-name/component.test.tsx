import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PersonName, type PersonNameProps } from './component.tsx'

async function textOf(person: PersonNameProps): Promise<string> {
  let html = await renderToString(<PersonName {...person} />)
  return html.replace(/<style.*?<\/style>|<[^>]*>/gs, '')
}

describe('PersonName', () => {
  it('is the name, with the address where the page gives one, or the address alone', async () => {
    let email = 'jan.novak@vednemesicnik.test'
    assert.equal(await textOf({ email: null, name: 'Jan Novák' }), 'Jan Novák')
    assert.equal(
      await textOf({ email, name: 'Jan Novák' }),
      'Jan Novák, jan.novak@vednemesicnik.test',
    )
    assert.equal(await textOf({ email, name: null }), email)
  })
})

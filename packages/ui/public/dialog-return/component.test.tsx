import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogReturn } from './component.tsx'

describe('DialogReturn', () => {
  it('draws nothing a person sees or hears', async () => {
    assert.match(await renderToString(<DialogReturn />), /<span hidden><\/span>/)
  })
})

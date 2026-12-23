import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { MarkedInView } from './component.tsx'

describe('MarkedInView', () => {
  it('draws nothing a person sees or hears', async () => {
    assert.match(await renderToString(<MarkedInView />), /<span hidden><\/span>/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ParentReturn } from './component.tsx'

describe('ParentReturn', () => {
  it('draws nothing a person sees or hears', async () => {
    assert.match(await renderToString(<ParentReturn />), /<span hidden><\/span>/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RadioGroup } from './component.tsx'

describe('RadioGroup', () => {
  it('sets its radios in a line that wraps', async () => {
    let html = await renderToString(<RadioGroup id="rhythm" />)
    assert.match(html, /<div id="rhythm" data-radio-group="" class="rmxc-[^" ]+"><\/div>$/)
    assert.match(html, /flex-wrap: wrap/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

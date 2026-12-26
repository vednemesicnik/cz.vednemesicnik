import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CharacterCount } from './component.tsx'

describe('CharacterCount', () => {
  it('writes the count and the limit after the hint, thousands apart', async () => {
    let html = await renderToString(
      <CharacterCount length={4136} limit={4000}>
        Prostý text.
      </CharacterCount>,
    )
    assert.match(html, /<span>Prostý text\.<\/span><span data-character-count=""/)
    assert.match(html, />4\u00a0136\u00a0\/\u00a04\u00a0000</)
    assert.doesNotMatch(html, /aria-live|role=/)
  })
})

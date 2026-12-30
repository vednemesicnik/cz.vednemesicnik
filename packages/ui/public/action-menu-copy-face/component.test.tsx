import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenuCopyFace } from './component.tsx'

describe('ActionMenuCopyFace', () => {
  it('draws both states, one of them off, and keeps the item’s words its name', async () => {
    let idle = await renderToString(<ActionMenuCopyFace isCopied={false} label="Kopírovat odkaz" />)
    assert.match(
      idle,
      /<span class="[^"]+">Kopírovat odkaz<\/span><span aria-hidden="true" data-off=""/,
    )
    assert.match(idle, /<\/svg>Zkopírováno</)

    let copied = await renderToString(<ActionMenuCopyFace isCopied label="Kopírovat odkaz" />)
    assert.match(
      copied,
      /<span data-off="" class="[^"]+">Kopírovat odkaz<\/span><span aria-hidden="true" class/,
    )
  })
})

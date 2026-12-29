import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { NoticeCheck } from './component.tsx'

describe('NoticeCheck', () => {
  it('draws an empty region a screen reader follows, before the server has answered', async () => {
    let html = await renderToString(
      <NoticeCheck csrfToken="token" href="/settings/check" load="1" />,
    )

    assert.match(html, /<div (?=[^>]*role="status")[^>]*><\/div>/)
  })
})

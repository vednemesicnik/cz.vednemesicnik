import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { unknownGroupMark } from '../unknown-group-mark.ts'
import { UnknownGroupsCheck } from './component.tsx'

describe('UnknownGroupsCheck', () => {
  it('draws nothing itself, and a marked note waits hidden for its answer', async () => {
    let html = await renderToString(
      <>
        <div {...unknownGroupMark('vybor@vednemesicnik.test')}>Skupinu služba nezná.</div>
        <UnknownGroupsCheck csrfToken="token" href="/settings/groups/check" load="1" />
      </>,
    )

    assert.match(
      html,
      /<div data-rmx-key="vybor@vednemesicnik\.test" data-rmx-preserve-attrs="hidden" data-unknown-group="vybor@vednemesicnik\.test" hidden[^>]*>Skupinu/,
    )
    assert.equal(html.replaceAll(/<!--.*?-->|<script.*?<\/script>/gs, '').match(/<\w+/g)?.length, 1)
  })
})

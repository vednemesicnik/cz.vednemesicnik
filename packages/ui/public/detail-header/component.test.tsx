import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PageTitle } from '../page-title/component.tsx'
import { StatusTag } from '../status-tag/component.tsx'
import { DetailHeader } from './component.tsx'

describe('DetailHeader', () => {
  it('holds the title and its state on one row, marked for both to place themselves', async () => {
    let html = await renderToString(
      <DetailHeader>
        <PageTitle>Jana Nováková</PageTitle>
        <StatusTag tone="waiting">Čeká</StatusTag>
      </DetailHeader>,
    )
    assert.match(
      html,
      /<div data-detail-header="" class="rmxc-[^"]+"><h1 class="rmxc-[^"]+">Jana Nováková<\/h1>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

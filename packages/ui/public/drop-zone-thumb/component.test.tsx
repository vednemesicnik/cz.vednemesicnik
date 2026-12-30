import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DropZoneThumb } from './component.tsx'

describe('DropZoneThumb', () => {
  it('is 72 px square unless the caller gives the box of its picture', async () => {
    let square = await renderToString(<DropZoneThumb alt="Podpis" src="/podpis.png" />)
    assert.match(square, /<img[^>]*height="72"[^>]*width="72"/)

    let wide = await renderToString(
      <DropZoneThumb alt="Podpis" height={54} src="/podpis.png" width={152} />,
    )
    assert.match(wide, /<img[^>]*height="54"[^>]*width="152"/)
    assert.match(wide, /data-drop-zone-thumb=""/)
  })

  it('stands on a light ground whatever the theme', async () => {
    let html = await renderToString(<DropZoneThumb alt="Podpis" src="/podpis.png" />)
    assert.match(html, /color-scheme: light/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FileRow } from './component.tsx'

describe('FileRow', () => {
  it('shows the name, the size and the action, and no picture without one', async () => {
    let html = await renderToString(
      <FileRow meta="1,2 MB" name="prohlaseni.pdf">
        <button type="button">Odebrat</button>
      </FileRow>,
    )
    assert.match(html, />prohlaseni\.pdf<\/span><span [^>]*>1,2 MB<\/span><\/div><button/)
    assert.doesNotMatch(html, /<img/)
  })

  it('draws the picture of a photo', async () => {
    let html = await renderToString(
      <FileRow
        meta="3,8 MB"
        name="IMG_1.jpg"
        thumbnail={{ alt: 'Náhled vybrané fotky', src: 'blob:x' }}
      />,
    )
    assert.match(html, /<img alt="Náhled vybrané fotky"[^>]*src="blob:x"/)
  })
})

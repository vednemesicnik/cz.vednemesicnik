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

  it('is only as tall as its text as a record', async () => {
    let chosen = await renderToString(<FileRow meta="1,2 MB" name="a.pdf" />)
    let record = await renderToString(<FileRow isRecord meta="1,2 MB" name="a.pdf" />)
    assert.doesNotMatch(chosen, /data-record=""/)
    assert.match(record, /data-record=""/)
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

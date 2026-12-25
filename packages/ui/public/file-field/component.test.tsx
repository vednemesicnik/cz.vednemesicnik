import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FileField, type FileFieldProps } from './component.tsx'

const FIELD: FileFieldProps = {
  hint: 'PDF nebo PNG, nejvýš 8 MB.',
  id: 'scan',
  isRequired: true,
  label: 'Podepsané prohlášení',
  limit: 8 * 1024 * 1024,
  name: 'scan',
  typeError: 'Nahrajte PDF nebo PNG.',
  types: ['application/pdf', 'image/png'],
}

describe('FileField', () => {
  it('is an empty zone around the form’s own file input', async () => {
    let html = await renderToString(<FileField {...FIELD} />)
    assert.match(html, /<input [^>]*accept="application\/pdf,image\/png"/)
    assert.match(html, /<input [^>]*name="scan"/)
    assert.match(html, /<input [^>]*aria-describedby="scan-hint"/)
    assert.match(html, />Vybrat soubor</)
    assert.doesNotMatch(html, /data-file-row/)
    assert.doesNotMatch(html, /data-invalid=""/)
  })

  it('says the server’s refusal at the zone and focuses it', async () => {
    let html = await renderToString(
      <FileField {...FIELD} error="Nahrajte podepsané prohlášení." hasFocus />,
    )
    assert.match(html, /<label [^>]*data-invalid=""/)
    assert.match(html, /<input [^>]*aria-invalid="true"/)
    assert.match(html, /<input [^>]*autofocus/)
    assert.match(html, /Nahrajte podepsané prohlášení\./)
  })
})

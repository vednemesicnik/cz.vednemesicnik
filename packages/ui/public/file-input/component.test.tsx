import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Field } from '../field/component.tsx'
import { FileInput } from './component.tsx'

describe('FileInput', () => {
  it('takes its id, its description and its marks from the field', async () => {
    let html = await renderToString(
      <Field error="Nahrajte soubor." hint="PDF" id="scan" isRequired>
        <FileInput name="scan" />
      </Field>,
    )
    assert.match(html, /<input [^>]*aria-describedby="scan-error scan-hint"/)
    assert.match(html, /<input [^>]*aria-invalid="true"/)
    assert.match(html, /<input [^>]*id="scan"/)
    assert.match(html, /<input [^>]*required/)
    assert.match(html, /<input [^>]*type="file"/)
  })
})

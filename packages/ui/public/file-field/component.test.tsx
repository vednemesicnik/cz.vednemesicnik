import * as assert from 'remix/assert'
import type { RemixNode } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FileField, type FileFieldProps } from './component.tsx'

/** The island set up once and drawn for each answer, whose props the runtime writes into one object. */
async function drawnFor(answers: FileFieldProps[]): Promise<string[]> {
  let props = { ...answers[0] } as FileFieldProps
  let handle = { props, queueTask() {}, signal: new AbortController().signal, update() {} }
  let render = (FileField as unknown as (from: typeof handle) => () => RemixNode)(handle)
  let pages: string[] = []
  for (let answer of answers) {
    Object.assign(props, { error: undefined }, structuredClone(answer))
    pages.push(await renderToString(render()))
  }
  return pages
}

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
  it('says a refusal that comes into the page already open, and drops it with the next answer', async () => {
    let refused = { ...FIELD, error: 'Nahrajte podepsané prohlášení.' }
    let pages = await drawnFor([FIELD, refused, FIELD, refused, { ...FIELD, isEmptied: true }])
    let [first, second, third, , fifth] = pages
    assert.doesNotMatch(first ?? '', /data-field-error=""/)
    assert.match(second ?? '', /data-field-error=""[\s\S]*Nahrajte podepsané prohlášení\./)
    assert.doesNotMatch(third ?? '', /data-field-error=""/)
    assert.doesNotMatch(fifth ?? '', /data-field-error=""/)
  })
})

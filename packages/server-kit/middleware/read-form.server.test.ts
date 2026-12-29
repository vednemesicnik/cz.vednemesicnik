import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { garbledForm } from '../fixtures/garbled-form.ts'
import { type FormLimits, readForm } from './read-form.server.ts'

const URL_OF_FORM = 'https://app.vednemesicnik.test/form'

/** What a page behind the middleware reads of the form, as `name=value` pairs. */
async function answerTo(
  request: Request,
  limits: FormLimits = { maxTotalSize: 1024 },
): Promise<Response> {
  let router = createRouter({ middleware: [readForm(limits)] })
  router.post('/form', (context) =>
    Response.json([...(context.get(FormData) as FormData).entries()]),
  )
  return router.fetch(request)
}

function formOf(value: string): Request {
  return new Request(URL_OF_FORM, { body: new URLSearchParams({ name: value }), method: 'POST' })
}

describe('readForm', () => {
  it('reads a form under the limit', async () => {
    assert.deepEqual(await (await answerTo(formOf('Redakce'))).json(), [['name', 'Redakce']])
  })

  it('answers a form over the limit 413, before the page reads it', async () => {
    assert.equal((await answerTo(formOf('a'.repeat(2048)))).status, 413)
  })

  it('answers a file over its limit 413, in a form the whole of which may be larger', async () => {
    function upload(size: number): Request {
      let form = new FormData()
      form.set('signature', new File(['a'.repeat(size)], 'podpis.png'))
      return new Request(URL_OF_FORM, { body: form, method: 'POST' })
    }
    let limits = { maxFiles: 1, maxFileSize: 1024 }

    assert.equal((await answerTo(upload(1024), limits)).status, 200)
    assert.equal((await answerTo(upload(1025), limits)).status, 413)
  })

  it('reads a body that will not parse as an empty form', async () => {
    assert.deepEqual(await (await answerTo(garbledForm(URL_OF_FORM))).json(), [])
  })
})

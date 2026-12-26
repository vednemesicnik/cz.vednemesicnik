import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { garbledForm } from '../fixtures/garbled-form.ts'
import { readForm } from './read-form.server.ts'

const URL_OF_FORM = 'https://app.vednemesicnik.test/form'

/** What a page behind the middleware reads of the form, as `name=value` pairs. */
async function answerTo(request: Request): Promise<Response> {
  let router = createRouter({ middleware: [readForm({ maxTotalSize: 1024 })] })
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

  it('reads a body that will not parse as an empty form', async () => {
    assert.deepEqual(await (await answerTo(garbledForm(URL_OF_FORM))).json(), [])
  })
})

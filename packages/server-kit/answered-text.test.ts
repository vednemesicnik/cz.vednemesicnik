import { compression } from 'remix/middleware/compression'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { answeredText } from './answered-text.ts'
import * as assert from './assert.ts'

const SENTENCE = 'Fakturu nejde stornovat. Je už zaplacená.'

/** The sentence as an app's router answers it to a browser that takes the encoding. */
async function answerIn(encoding: string): Promise<Response> {
  let router = createRouter({ middleware: [compression()] })
  router.post('/', () => new Response(SENTENCE, { status: 422 }))
  return router.fetch(
    new Request('http://localhost/', {
      headers: { 'Accept-Encoding': encoding },
      method: 'POST',
    }),
  )
}

describe('answeredText', () => {
  for (let encoding of ['br', 'gzip', 'deflate']) {
    it(`reads an answer that ${encoding} encoded, and leaves it whole`, async () => {
      let answer = await answerIn(encoding)
      assert.equal(answer.headers.get('Content-Encoding'), encoding)
      assert.equal(await answeredText(answer), SENTENCE)
      assert.equal(answer.bodyUsed, false)
    })
  }

  it('reads an answer nothing encoded', async () => {
    assert.equal(await answeredText(new Response(SENTENCE)), SENTENCE)
  })

  it('refuses an encoding it does not know', async () => {
    let answer = new Response(SENTENCE, { headers: { 'Content-Encoding': 'zstd' } })
    await assert.rejects(() => answeredText(answer), /zstd/)
  })
})

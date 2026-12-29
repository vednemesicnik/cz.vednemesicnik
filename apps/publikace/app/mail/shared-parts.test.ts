import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

/*
 * The paragraph, the card, the button and the colours are the server kit's. What an e-mail writes
 * itself is what no other app has: a heading of a part, an item under a line, the quoted reply.
 */
const OWN_PARTS: [string, RegExp][] = [
  ['a colour', /#[0-9a-f]{3,8}\b|\brgba?\(/i],
  ['a card', /\bcard(?:Ground|Line|Text)\b/],
  ['a button', /<a\b[^>]*\bstyle=/],
  ['a paragraph', /margin:0 0 (?:8|16)px;font-size:1[345]px;line-height:1\.6/],
]

const DIRECTORY = fileURLToPath(new URL('.', import.meta.url))

describe('the e-mails of Publikace', () => {
  it('write no colour, card, button or paragraph of their own', () => {
    let files = readdirSync(DIRECTORY).filter(
      (name) => name.endsWith('.ts') && !name.includes('test'),
    )
    let found = files.flatMap((name) => {
      let source = readFileSync(`${DIRECTORY}${name}`, 'utf8')
      return OWN_PARTS.filter(([, pattern]) => pattern.test(source)).map(
        ([part]) => `${name}: ${part}`,
      )
    })
    assert.ok(files.includes('consent-email.server.ts'))
    assert.deepEqual(found, [])
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { describeUserAgent, hasDeviceName } from './user-agent.ts'

/*
 * Real strings, because the whole difficulty is that they lie: every browser claims to be
 * Mozilla, Edge claims to be Chrome and Chrome claims to be Safari. A test written from
 * what the tokens *ought* to be would pass against a parser that names half of them Safari.
 */
const CHROME_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
const EDGE_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0'
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:143.0) Gecko/20100101 Firefox/143.0'
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36'

describe('describeUserAgent', () => {
  it('names the browser and the system, and nothing else', () => {
    assert.equal(describeUserAgent(CHROME_MAC), 'Chrome · macOS')
    assert.equal(describeUserAgent(FIREFOX_LINUX), 'Firefox · Linux')
  })

  it('believes the last claim, not the first', () => {
    // Edge writes Chrome and Safari into its own string; an iPhone writes `like Mac OS X`;
    // Android writes Linux. Each of these is the token order that catches a naive parser.
    assert.equal(describeUserAgent(EDGE_WINDOWS), 'Edge · Windows')
    assert.equal(describeUserAgent(SAFARI_IPHONE), 'Safari · iPhone')
    assert.equal(describeUserAgent(CHROME_ANDROID), 'Chrome · Android')
  })

  it('gives up in words rather than in punctuation', () => {
    // The row still has to be readable and endable — "· Windows" would be neither.
    for (let value of [null, '', '   ', 'curl/8.7.1']) {
      assert.equal(describeUserAgent(value), 'Neznámé zařízení')
    }
  })

  it('keeps whichever half it did recognise', () => {
    assert.equal(describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'Windows')
  })
})

/*
 * What decides the wording of the toast: `9g` drops the slot rather than printing
 * "Přihlášení na Neznámé zařízení ukončeno".
 */
describe('hasDeviceName', () => {
  it('is false only for the giving-up answer', () => {
    assert.equal(hasDeviceName(describeUserAgent(CHROME_MAC)), true)
    assert.equal(hasDeviceName(describeUserAgent(null)), false)
  })
})

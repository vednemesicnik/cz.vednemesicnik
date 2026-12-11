import { readFile } from 'node:fs/promises'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { BUNDLE_CSS, generateTokens, TOKENS_CSS, TOKENS_JSON } from './generate.ts'

function tokensJson(color: unknown[], shadow: unknown[] = []) {
  return JSON.stringify({
    color: { tokens: color },
    shadow: { tokens: shadow },
    type: { fonts: [], families: {} },
  })
}

const BUNDLE =
  '/* Composites */\n:root { --x: 1; }\n\n/* ============================================================\n   Components\n.a-component {}'

describe('generateTokens', () => {
  it('keeps public/tokens.css in step with the copy in ds/', async () => {
    let [json, bundle, written] = await Promise.all([
      readFile(TOKENS_JSON, 'utf8'),
      readFile(BUNDLE_CSS, 'utf8'),
      readFile(TOKENS_CSS, 'utf8'),
    ])

    assert.equal(written, generateTokens(json, bundle), 'run `pnpm ui:tokens`')
  })

  it('writes a value that differs by theme as light-dark(), an alias as var()', () => {
    let css = generateTokens(
      tokensJson([
        { name: 'color-white', value: '#ffffff' },
        { name: 'bg', value: { light: '{color-white}', dark: '#0a0a0f' } },
        { name: 'paper', value: { light: '{color-white}', dark: '{color-white}' } },
      ]),
      BUNDLE,
    )

    assert.match(css, /color-scheme: light dark;/)
    assert.match(css, /--bg: light-dark\(var\(--color-white\), #0a0a0f\);/)
    assert.match(css, /--paper: var\(--color-white\);/)
    assert.doesNotMatch(css, /data-theme="dark"/)
  })

  it('puts light-dark() around each colour of a shadow', () => {
    let css = generateTokens(
      tokensJson(
        [],
        [
          {
            name: 'shadow-sm',
            value: {
              light: '0 1px 3px 0 rgba(0, 0, 0, 0.06), 0 1px 2px 0 rgba(0, 0, 0, 0.04)',
              dark: '0 1px 3px 0 rgba(0, 0, 0, 0.5), 0 1px 2px 0 rgba(0, 0, 0, 0.4)',
            },
          },
        ],
      ),
      BUNDLE,
    )

    assert.match(
      css,
      /--shadow-sm: 0 1px 3px 0 light-dark\(rgba\(0, 0, 0, 0\.06\), rgba\(0, 0, 0, 0\.5\)\), 0 1px 2px 0 light-dark\(rgba\(0, 0, 0, 0\.04\), rgba\(0, 0, 0, 0\.4\)\);/,
    )
  })

  it('refuses a shadow whose geometry differs by theme', () => {
    assert.throws(
      () =>
        generateTokens(
          tokensJson(
            [],
            [{ name: 'shadow-xs', value: { light: '0 1px 2px #000', dark: '0 2px 2px #000' } }],
          ),
          BUNDLE,
        ),
      /differ in more than colour/,
    )
  })

  it('carries the composites of bundle.css and none of its components', () => {
    let css = generateTokens(tokensJson([]), BUNDLE)

    assert.match(css, /--x: 1;/)
    assert.doesNotMatch(css, /a-component/)
  })

  it('refuses a bundle.css whose composites it cannot find', () => {
    assert.throws(() => generateTokens(tokensJson([]), '.a-component {}'), /composites block/)
  })
})

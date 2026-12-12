import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { EmailAddress } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>(?:(?!</style>)[\\s\\S])*'

/** The markup without the styles and the classes: what may break, and where. */
async function drawn(email: string): Promise<string> {
  let html = await renderToString(<EmailAddress email={email} />)
  return html
    .replace(/<head>[\s\S]*?<\/head>/, '')
    .replace(/ class="[^"]*"/g, '')
    .replace(/<wbr\s*\/?>/g, '|')
}

describe('EmailAddress', () => {
  it('may break before the @ and before the ending, the domain in a box of its own', async () => {
    assert.equal(
      await drawn('petra.dvorakova@external.test'),
      '<span>petra.dvorakova|<span>@external|.test</span></span>',
    )
  })

  it('keeps the domain whole while it fits a line', async () => {
    let html = await renderToString(<EmailAddress email="eva@external.test" />)
    assert.match(html, new RegExp(`${STYLE}display: inline-block;[^}]*max-width: 100%`))
    assert.match(html, new RegExp(`${STYLE}overflow-wrap: anywhere`))
  })

  it('splits at the last @ and the last dot', async () => {
    assert.equal(
      await drawn('"a@b"@mail.external.test'),
      '<span>"a@b"|<span>@mail.external|.test</span></span>',
    )
  })

  it('writes a domain without a dot, and a text without an @, as they are', async () => {
    assert.equal(await drawn('vybor@localhost'), '<span>vybor|<span>@localhost</span></span>')
    assert.equal(await drawn('vybor'), '<span>vybor</span>')
  })
})

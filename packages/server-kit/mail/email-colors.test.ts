import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { EMAIL_COLORS } from './email-colors.ts'

/* The token each colour copies, as the design system's `EmailMessage` names them. */
const TOKENS: Record<keyof typeof EMAIL_COLORS, string> = {
  buttonGround: 'primary',
  buttonText: 'text-on-accent',
  cardGround: 'color-charcoal-100',
  cardLine: 'border-on-tint',
  cardText: 'color-charcoal-900',
  line: 'color-charcoal-300',
  quoteText: 'color-charcoal-600',
}

type Token = { name: string; value: string | { light: string } }

const DESIGN_TOKENS = new URL('../../ui/ds/tokens.json', import.meta.url)
const MAIL_DIRECTORY = fileURLToPath(new URL('.', import.meta.url))

let { color } = JSON.parse(readFileSync(DESIGN_TOKENS, 'utf8')) as { color: { tokens: Token[] } }

/** The value in the light theme, through the roles down to the primitive. */
function valueOf(name: string): string | undefined {
  let value = color.tokens.find((token) => token.name === name)?.value
  let light = typeof value === 'object' ? value.light : value
  let reference = light?.match(/^\{(.+)\}$/)?.[1]
  return reference === undefined ? light : valueOf(reference)
}

describe('the colours of the e-mails', () => {
  it('are the values of the design system’s tokens', () => {
    for (let [role, value] of Object.entries(EMAIL_COLORS)) {
      let token = TOKENS[role as keyof typeof EMAIL_COLORS]
      assert.equal(value, valueOf(token)?.toLowerCase(), `${role} copies ${token}`)
    }
  })

  it('are written nowhere else among the parts', () => {
    let files = readdirSync(MAIL_DIRECTORY).filter(
      (name) => name.endsWith('.ts') && !name.endsWith('.test.ts') && name !== 'email-colors.ts',
    )
    assert.ok(files.includes('body.server.ts'))
    let strangers = files.filter((name) =>
      /#[0-9a-f]{3,8}\b|\brgba?\(/i.test(readFileSync(`${MAIL_DIRECTORY}${name}`, 'utf8')),
    )
    assert.deepEqual(strangers, [])
  })
})

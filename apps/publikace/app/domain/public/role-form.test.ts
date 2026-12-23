import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { checkRole, MAX_ROLE_TEXT_LENGTH } from './role-form.ts'

function keysOf(input: { name: string; webLabel: string }): string[] {
  let check = checkRole(input)
  return check.ok ? [] : check.errors.map(({ key }) => key)
}

describe('the form of a role', () => {
  it('spares no space and no invisible character, and composes the letters', () => {
    let check = checkRole({
      name: ' Zvukar\u030cka/\u200bzvukar\u030c ',
      webLabel: 'Zvuk\u00a0 a  hud\u00adba',
    })
    assert.deepEqual(check, {
      ok: true,
      role: { name: 'Zvukařka/zvukař', webLabel: 'Zvuk a hudba' },
    })
  })

  it('needs both the name and the heading, which spaces alone are not', () => {
    assert.deepEqual(keysOf({ name: '', webLabel: '\u00a0 ' }), ['name', 'web-label'])
    assert.deepEqual(keysOf({ name: 'Zvukařka/zvukař', webLabel: '' }), ['web-label'])
  })

  it('counts the length in characters', () => {
    let longest = '🎧'.repeat(MAX_ROLE_TEXT_LENGTH)
    assert.deepEqual(keysOf({ name: longest, webLabel: longest }), [])
    assert.deepEqual(keysOf({ name: `${longest}a`, webLabel: 'Zvuk' }), ['name'])
  })
})

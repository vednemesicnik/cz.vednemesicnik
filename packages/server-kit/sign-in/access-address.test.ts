import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import {
  addedGroupMessage,
  administratorAddedMessage,
  checkAddress,
  duplicateMessage,
} from './access-address.ts'

describe('checkAddress', () => {
  it('normalises an address on the domain', () => {
    assert.deepEqual(checkAddress('  Eva@Vednemesicnik.test ', 'vednemesicnik.test'), {
      email: 'eva@vednemesicnik.test',
      ok: true,
    })
  })

  it('says nothing about the domain when the text is not an address at all', () => {
    assert.deepEqual(checkAddress('eva', 'vednemesicnik.test'), {
      message: 'Zadejte platnou e-mailovou adresu.',
      ok: false,
    })
  })

  it('refuses an address on another domain without repeating the domain the hint names', () => {
    assert.deepEqual(checkAddress('eva@external.test', 'vednemesicnik.test'), {
      message: 'Použijte adresu na doméně spolku.',
      ok: false,
    })
  })

  it('refuses everything when no domain is configured', () => {
    assert.equal(checkAddress('eva@vednemesicnik.test', '').ok, false)
  })
})

describe('the words of an access list', () => {
  it('names an account and a group in their own grammar', () => {
    assert.equal(
      duplicateMessage('account', 'eva@vednemesicnik.test'),
      'Účet eva@vednemesicnik.test už je přidaný.',
    )
    assert.equal(
      duplicateMessage('group', 'vybor@vednemesicnik.test'),
      'Skupina vybor@vednemesicnik.test už je přidaná.',
    )
  })

  it('names an added group by its name in quotes, or by its address without one', () => {
    assert.equal(
      addedGroupMessage('sefredakce@vednemesicnik.test', 'Šéfredakce 2026'),
      'Přidána skupina „Šéfredakce 2026“.',
    )
    assert.equal(
      addedGroupMessage('vybor@vednemesicnik.test', null),
      'Přidána skupina vybor@vednemesicnik.test.',
    )
  })

  it('says who became an administrator', () => {
    assert.equal(
      administratorAddedMessage('eva@vednemesicnik.test'),
      'eva@vednemesicnik.test je správcem.',
    )
  })
})

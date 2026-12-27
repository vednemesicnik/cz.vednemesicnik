import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import {
  addedGroupMessage,
  administratorAddedMessage,
  administratorHint,
  groupRefusal,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  checkAddress,
  duplicateMessage,
  GROUP_CHANGE_SHOWS,
  unknownGroupMessage,
} from './access-address.ts'
import { SETTLED_TTL } from './group-answers.server.ts'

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

  it('refuses a group the service does not know or cannot answer about, member or not', () => {
    let group = 'vybor@vednemesicnik.test'
    assert.match(groupRefusal({ status: 'unknown-group' }, group) ?? '', /vybor@vednemesicnik/)
    assert.equal(groupRefusal({ status: 'unavailable' }, group), MEMBERSHIP_UNAVAILABLE_MESSAGE)
    assert.equal(groupRefusal({ groupName: null, status: 'not-member' }, group), undefined)
  })

  it('says one step for a group the service does not know, at the field and under a row', () => {
    let group = 'vybor@vednemesicnik.test'
    assert.equal(
      unknownGroupMessage(group),
      'Požádejte správce domény o\u00a0povolení ověřování členství ve skupině vybor@vednemesicnik.test.',
    )
    assert.equal(groupRefusal({ status: 'unknown-group' }, group), unknownGroupMessage(group))
    assert.equal(
      unknownGroupMessage(group, { mayBeAccount: true }),
      'Pokud je to adresa skupiny, požádejte správce domény o\u00a0povolení ověřování členství ve skupině vybor@vednemesicnik.test.',
    )
  })

  it('promises a changed group no sooner than a kept answer ends', () => {
    assert.ok(GROUP_CHANGE_SHOWS.includes(`do ${SETTLED_TTL.total('minutes')} minut`))
  })

  it('says who becomes an administrator, before and after', () => {
    assert.equal(
      administratorHint('vednemesicnik.test'),
      'Jen adresa @vednemesicnik.test. Přidaný účet bude správcem.',
    )
    assert.equal(
      administratorAddedMessage('eva@vednemesicnik.test'),
      'eva@vednemesicnik.test je správcem.',
    )
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { RosterPerson } from './roster.ts'
import {
  addressAssignedToast,
  contributionLine,
  contributionsLabel,
  dismissedToast,
  formerHolderLine,
  formerHoldersNote,
  moreContributionsLabel,
  moreFoundText,
  notWaitingToast,
  otherNamesNote,
  outsideSinceLine,
  roleNote,
  sentNamesLabel,
  signaturesLine,
} from './suggestion-list.ts'

function plain(text: string | null): string | null {
  return text === null ? null : text.replaceAll('\u00a0', ' ')
}

describe('the words of a proposal', () => {
  it('say what came, when and to which issue', () => {
    let base = {
      at: Temporal.Instant.from('2026-12-18T09:00:00Z'),
      email: 'anna@external.test',
      id: 'x',
      issueName: 'VDM_2027_1',
      name: 'Anna Veselá',
      title: 'Den, kdy škola ztichla',
    }
    assert.equal(
      plain(contributionLine({ ...base, articleId: 'a', kind: 'article' })),
      'Článek · VDM_2027_1 · 18. 12. 2026',
    )
    assert.equal(
      plain(
        contributionLine({
          ...base,
          articleId: 'a',
          count: 4,
          groupId: null,
          kind: 'artworks',
          signatures: [],
        }),
      ),
      'Obrazová díla · 4 díla · VDM_2027_1 · 18. 12. 2026',
    )
  })

  it('name at most three of those the artworks are signed by', () => {
    assert.equal(plain(signaturesLine([])), 'Jména v podpisu děl: neuvedena')
    assert.equal(plain(signaturesLine(['A', 'B', 'C'])), 'Jména v podpisu děl: A, B, C')
    assert.equal(
      plain(signaturesLine(['A', 'B', 'C', 'D', 'E'])),
      'Jména v podpisu děl: A, B, C a další 2',
    )
  })

  it('count what is folded and what the search has more of', () => {
    assert.deepEqual([2, 4, 5, 9].map(moreContributionsLabel).map(plain), [
      'Další 2 příspěvky',
      'Další 4 příspěvky',
      'Dalších 5 příspěvků',
      'Dalších 9 příspěvků',
    ])
    assert.deepEqual(
      [1, 3, 14].map((count) => plain(moreFoundText(count))?.split('.')[0]),
      [
        'Hledání odpovídá další 1 člověk',
        'Hledání odpovídají další 3 lidé',
        'Hledání odpovídá dalších 14 lidí',
      ],
    )
  })

  it('say of the roles only what the artworks leave open', () => {
    assert.equal(roleNote({ kinds: ['article'] }), null)
    assert.match(plain(roleNote({ kinds: ['artworks'] })) ?? '', /^Vyberte roli podle/)
    assert.match(plain(roleNote({ kinds: ['article', 'artworks'] })) ?? '', /^U této adresy jsou i/)
  })

  it('warn of another name on the address', () => {
    assert.equal(otherNamesNote([]), null)
    assert.match(plain(otherNamesNote(['Filip Beneš'])) ?? '', /Filip Beneš\. Pokud/)
    assert.match(
      plain(otherNamesNote(['Filip Beneš', 'Ema Bílá'])) ?? '',
      /Filip Beneš, Ema Bílá\. Pokud/,
    )
  })
})

describe('the words of a return', () => {
  let person = (name: string, leftOn: string | null): RosterPerson => ({
    changedAt: Temporal.Instant.from('2026-11-01T09:00:00Z'),
    changedBy: null,
    confirmedOn: null,
    emails: [],
    id: name,
    isInNewsroom: false,
    joinedOn: null,
    leftOn: leftOn === null ? null : Temporal.PlainDate.from(leftOn),
    name,
    roles: [],
  })
  let lucie = person('Lucie Benešová', '2026-06-30')
  let jan = person('Jan Říha', null)

  it('say since when somebody is outside, or that nobody knows', () => {
    assert.equal(plain(formerHolderLine(lucie)), 'Lucie Benešová · mimo redakci od 30. 6. 2026')
    assert.equal(plain(formerHolderLine(jan)), 'Jan Říha · mimo redakci')
    assert.equal(plain(outsideSinceLine(lucie)), 'Mimo redakci od 30. 6. 2026')
    assert.equal(plain(outsideSinceLine(jan)), 'Mimo redakci (datum odchodu není známo)')
  })

  it('call a contribution one after leaving only where the day is known', () => {
    assert.equal(plain(contributionsLabel(1, true)), 'Příspěvek po odchodu')
    assert.equal(plain(contributionsLabel(3, true)), 'Příspěvky po odchodu')
    assert.equal(contributionsLabel(1), 'Příspěvek')
  })

  it('count the names and what they came with', () => {
    assert.equal(plain(sentNamesLabel(1, 1)), 'Jméno u příspěvku')
    assert.equal(plain(sentNamesLabel(1, 2)), 'Jméno u příspěvků')
    assert.equal(plain(sentNamesLabel(2, 2)), 'Jména u příspěvků')
  })

  it('name who has the address before somebody new is added', () => {
    assert.equal(formerHoldersNote({ formerHolders: [] }), null)
    assert.match(
      plain(formerHoldersNote({ formerHolders: [lucie] })) ?? '',
      /^Stejnou adresu už má v soupisce Lucie Benešová \(mimo redakci\)\./,
    )
    assert.match(
      plain(formerHoldersNote({ formerHolders: [lucie, lucie, jan] })) ?? '',
      /^Stejnou adresu už mají v soupisce Lucie Benešová, Lucie Benešová a Jan Říha\. Všichni jsou /,
    )
  })
})

describe('the words after a decision', () => {
  it('say what a dismissal holds for', () => {
    let toast = (kinds: ('article' | 'artworks')[]) => plain(dismissedToast({ kinds }))
    assert.match(toast(['article']) ?? '', /^Návrh je vyřazený\. Další článek z této adresy /)
    assert.match(toast(['artworks']) ?? '', /Další obrazová díla /)
    assert.match(toast(['article', 'artworks']) ?? '', /Další příspěvek /)
  })

  it('say that whoever got the address stays outside the newsroom', () => {
    let person = { isInNewsroom: true, isReturn: false, name: 'Barbora Šimková' }
    let email = 'simkova.b@external.test'
    assert.equal(
      plain(addressAssignedToast(person, email)),
      'Barbora Šimková má teď v soupisce adresu simkova.b@external.test.',
    )
    assert.match(
      plain(addressAssignedToast({ ...person, isInNewsroom: false }, email)) ?? '',
      /Zůstává mimo redakci\.$/,
    )
    assert.match(
      plain(addressAssignedToast({ ...person, isInNewsroom: false, isReturn: true }, email)) ?? '',
      /Zůstává mimo redakci\. Návrat můžete potvrdit na kartě\.$/,
    )
  })

  it('say that nothing was saved only when something was sent', () => {
    let taken = { kind: 'taken' as const, name: 'Eva Adamová' }
    assert.equal(
      plain(notWaitingToast(taken, true)),
      'Adresu už má v soupisce Eva Adamová. Vaše změny se neuložily.',
    )
    assert.equal(plain(notWaitingToast(taken, false)), 'Návrh už tu není.')
    assert.equal(
      plain(notWaitingToast({ kind: 'gone' }, true)),
      'Návrh už tu není. Vaše změny se neuložily.',
    )
  })
})

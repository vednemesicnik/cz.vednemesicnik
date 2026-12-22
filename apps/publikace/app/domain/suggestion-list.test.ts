import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  addressAssignedToast,
  contributionLine,
  dismissedToast,
  moreContributionsLabel,
  moreFoundText,
  notWaitingToast,
  otherNamesNote,
  roleNote,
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
    assert.equal(otherNamesNote({ otherNames: [] }), null)
    assert.match(
      plain(otherNamesNote({ otherNames: ['Filip Beneš'] })) ?? '',
      /Filip Beneš\. Pokud/,
    )
    assert.match(
      plain(otherNamesNote({ otherNames: ['Filip Beneš', 'Ema Bílá'] })) ?? '',
      /Filip Beneš, Ema Bílá\. Pokud/,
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
    let person = { isInNewsroom: true, name: 'Barbora Šimková' }
    let email = 'simkova.b@external.test'
    assert.equal(
      plain(addressAssignedToast(person, email)),
      'Barbora Šimková má teď v soupisce adresu simkova.b@external.test.',
    )
    assert.match(
      plain(addressAssignedToast({ ...person, isInNewsroom: false }, email)) ?? '',
      /Zůstává mimo redakci\.$/,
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

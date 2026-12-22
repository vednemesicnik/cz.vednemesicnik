import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  holderNames,
  removeRoleTexts,
  renameNote,
  roleAddedToast,
  roleChangedToast,
  roleSavedToast,
} from './role-list.ts'

function plain(text: string | null): string | null {
  return text === null ? null : text.replaceAll('\u00a0', ' ')
}

function namesUpTo(count: number): string | null {
  return plain(
    holderNames(Array.from({ length: count }, (_, index) => ({ name: `Č${index + 1}` }))),
  )
}

describe('who has a role', () => {
  it('is named whole up to six people, then five and the number of the rest', () => {
    assert.equal(namesUpTo(1), 'Č1')
    assert.equal(namesUpTo(2), 'Č1 a Č2')
    assert.equal(namesUpTo(6), 'Č1, Č2, Č3, Č4, Č5 a Č6')
    assert.equal(namesUpTo(7), 'Č1, Č2, Č3, Č4, Č5 a další 2')
    assert.equal(namesUpTo(9), 'Č1, Č2, Č3, Č4, Č5 a další 4')
    assert.equal(namesUpTo(10), 'Č1, Č2, Č3, Č4, Č5 a dalších 5')
  })

  it('keeps the role under another name, which the form says once somebody has it', () => {
    assert.deepEqual([0, 1, 3, 13].map(renameNote).map(plain), [
      null,
      'Roli má 1 člověk. Zůstane mu i pod novým názvem.',
      'Roli mají 3 lidé. Zůstane jim i pod novým názvem.',
      'Roli má 13 lidí. Zůstane jim i pod novým názvem.',
    ])
  })
})

describe('what a change of a role says', () => {
  it('names another role under the same heading', () => {
    let role = { name: 'Editorka/editor', webLabel: 'Redakce' }
    let shared = 'Označení „Redakce“ má i role Redaktorka/redaktor.'
    let added =
      'Role Editorka/editor je na konci seznamu. Na webu se zobrazí, až ji bude mít někdo v redakci.'
    assert.equal(plain(roleAddedToast(role, null)), added)
    assert.equal(plain(roleAddedToast(role, 'Redaktorka/redaktor')), `${added} ${shared}`)
    assert.equal(roleSavedToast('Redakce', null), 'Uloženo.')
    assert.equal(plain(roleSavedToast('Redakce', 'Redaktorka/redaktor')), `Uloženo. ${shared}`)
  })

  it('tells a name changed meanwhile from a heading', () => {
    let seen = { name: 'Korektorka/korektor' }
    assert.match(
      roleChangedToast(seen, { name: 'Korektorka/korektor', webLabel: 'Korektury' }),
      /^Označení role Korektorka\/korektor na.webu se mezitím změnilo\./,
    )
    assert.match(
      roleChangedToast(seen, { name: 'Jazyková redaktorka/redaktor', webLabel: 'Korektury' }),
      /^Role se mezitím přejmenovala na.„Jazyková redaktorka\/redaktor“\./,
    )
  })

  it('warns before the preselected role and before the last one', () => {
    let count = (isPreselectedForArticles: boolean, isLast: boolean) =>
      removeRoleTexts({ isLast, isPreselectedForArticles }).length
    assert.deepEqual([count(false, false), count(true, false), count(true, true)], [1, 2, 3])
  })
})

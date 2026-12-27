import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { BEGINNING_LENGTH, beginningOf, inNameOrder } from './archive.ts'

describe('the beginning of a text in the archive', () => {
  it('is the whole of a short one, in one line', () => {
    assert.equal(
      beginningOf('Zaplaceno.\n\nFaktura je ve složce.'),
      'Zaplaceno. Faktura je ve složce.',
    )
    let full = 'a'.repeat(BEGINNING_LENGTH)
    assert.equal(beginningOf(full), full)
  })

  it('ends a longer one behind a whole word, and not on a preposition of one letter', () => {
    let text =
      '500 výtisků za 21 400 Kč, tiskárna je dovezla o dva dny dřív. Nabídky ostatních tří tiskáren jsou v tabulce v odkazech.'
    assert.equal(
      beginningOf(text),
      '500 výtisků za 21 400 Kč, tiskárna je dovezla o dva dny dřív. Nabídky ostatních tří tiskáren jsou…',
    )
    let word = 'a'.repeat(BEGINNING_LENGTH - 1)
    assert.equal(beginningOf(`${word} dál`), `${word}…`)
  })

  it('leaves no comma before the ellipsis', () => {
    assert.equal(beginningOf(`${'a'.repeat(90)}, ${'b'.repeat(20)}`), `${'a'.repeat(90)}…`)
  })

  it('cuts a word longer than the row, never a character', () => {
    assert.equal(beginningOf('a'.repeat(200)), `${'a'.repeat(BEGINNING_LENGTH - 1)}…`)
    assert.equal(beginningOf('🖨'.repeat(200)), `${'🖨'.repeat(BEGINNING_LENGTH - 1)}…`)
  })
})

describe('the names in the archive', () => {
  it('stand as a Czech list sorts them', () => {
    assert.deepEqual(inNameOrder(['Šárka', 'Tomáš', 'Chrudoš', 'Hana', 'Cyril']), [
      'Cyril',
      'Hana',
      'Chrudoš',
      'Šárka',
      'Tomáš',
    ])
  })
})

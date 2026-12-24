import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type PrintedHolder,
  printRows,
  TEXT_CHANGED_KEPT_NOTE,
  TEXT_CHANGED_OLDER_NOTE,
  TEXT_CHANGED_NOTE,
  textNote,
} from './print-sheet.ts'

const EARLIER = Temporal.Instant.from('2026-12-20T10:00:00Z')
const LATER = EARLIER.add({ hours: 5 })

const ARTICLE: PrintedHolder = {
  artworks: [
    {
      author: 'Klára Šimková',
      changedAt: LATER,
      fileId: 'copy-1',
      name: 'obr-01.jpg',
      source: 'vlastní archiv',
    },
    { author: '', changedAt: null, fileId: 'copy-2', name: 'obr-02.jpg', source: '' },
  ],
  name: 'Kavárna v knihovně',
  note: '',
  text: { changedAt: EARLIER, fileId: 'text-1' },
}

describe('the rows of the Podklady sheet', () => {
  it('stand one for each artwork, with the article’s text and the later of the two times', () => {
    let rows = printRows([ARTICLE])
    assert.deepEqual(
      rows.map((row) => [row.article, row.text?.label, row.image?.label, row.author, row.source]),
      [
        [
          'Kavárna v knihovně',
          'Kavárna v knihovně',
          'obr-01.jpg',
          'Klára Šimková',
          'vlastní archiv',
        ],
        ['Kavárna v knihovně', 'Kavárna v knihovně', 'obr-02.jpg', '', ''],
      ],
    )
    assert.deepEqual(
      rows.map((row) => row.updatedAt),
      [LATER, EARLIER],
    )
    assert.ok(rows[0]?.text?.url.includes('text-1'))
    assert.ok(rows[0]?.image?.url.includes('copy-1'))
  })

  it('has one for an article without artworks, and for one that only waits', () => {
    let [text] = printRows([{ ...ARTICLE, artworks: [] }])
    assert.deepEqual([text?.image, text?.updatedAt], [null, EARLIER])
    let [waiting] = printRows([{ ...ARTICLE, artworks: [], note: TEXT_CHANGED_NOTE, text: null }])
    assert.deepEqual(
      [waiting?.text, waiting?.note, waiting?.updatedAt],
      [null, TEXT_CHANGED_NOTE, null],
    )
  })

  it('notes a changed text by which approved one is in the folder', () => {
    for (let held of ['last', 'none', 'older'] as const) {
      assert.equal(textNote({ held, isChanged: false }), '')
    }
    assert.equal(textNote({ held: 'none', isChanged: true }), TEXT_CHANGED_NOTE)
    assert.equal(textNote({ held: 'last', isChanged: true }), TEXT_CHANGED_KEPT_NOTE)
    assert.equal(textNote({ held: 'older', isChanged: true }), TEXT_CHANGED_OLDER_NOTE)
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type CommentThread,
  hashSuggestionId,
  newItemIds,
  suggestionHashesIn,
} from './comment-news.ts'

const SINCE = Temporal.Instant.from('2026-12-14T08:00:00.123Z')
const LATER = SINCE.add({ minutes: 1 })
const EARLIER = SINCE.subtract({ minutes: 1 })

function thread(fields: Partial<CommentThread> & { id: string }): CommentThread {
  return {
    content: 'Tady bych přidal zdroj.',
    createdAt: LATER,
    isDeleted: false,
    isResolved: false,
    replies: [],
    ...fields,
  }
}

describe('newItemIds', () => {
  it('takes what was written after the last telling, a reply in an old thread too', () => {
    let threads = [
      thread({ id: 'new' }),
      thread({
        createdAt: EARLIER,
        id: 'old',
        replies: [thread({ createdAt: EARLIER, id: 'old-reply' }), thread({ id: 'new-reply' })],
      }),
      thread({ createdAt: SINCE, id: 'the-same-moment' }),
    ]
    assert.deepEqual(newItemIds(threads, SINCE), ['new', 'new-reply'])
  })

  it('leaves out the deleted, the empty and every thread that was resolved', () => {
    let threads = [
      thread({ id: 'deleted', isDeleted: true, replies: [thread({ id: 'under-deleted' })] }),
      thread({ id: 'resolved', isResolved: true, replies: [thread({ id: 'under-resolved' })] }),
      thread({ content: ' \n', id: 'empty' }),
      thread({
        createdAt: EARLIER,
        id: 'reopened',
        replies: [
          thread({ content: '', id: 'reopening' }),
          thread({ id: 'deleted-reply', isDeleted: true }),
        ],
      }),
    ]
    assert.deepEqual(newItemIds(threads, SINCE), [])
  })
})

describe('suggestionHashesIn', () => {
  it('hashes an ID as the stored ones are hashed', () => {
    /* What `hash-text.gs` of `SCRIPT__Publication__Article_Comments` answers for the same texts. */
    assert.equal(hashSuggestionId('suggest.abc123'), '1bybuwh')
    assert.equal(hashSuggestionId('suggest.ido1x9'), '5ufuv7')
    assert.equal(hashSuggestionId('kix.návrh'), 'lyryoy')
  })

  it('finds a suggestion in every shape the Docs API names it in, each once', () => {
    let document = {
      tabs: [
        {
          childTabs: [
            { documentTab: { footnotes: { note: { suggestedInsertionIds: ['in-child-tab'] } } } },
          ],
          documentTab: {
            body: {
              content: [
                {
                  table: {
                    tableRows: [
                      {
                        suggestedDeletionIds: ['row'],
                        tableCells: [{ suggestedTableCellStyleChanges: { cell: {} } }],
                      },
                    ],
                  },
                },
                {
                  paragraph: {
                    elements: [
                      { textRun: { content: 'a', suggestedInsertionIds: ['text', 'other'] } },
                      { textRun: { content: 'b', suggestedInsertionIds: ['text'] } },
                    ],
                    suggestedParagraphStyleChanges: {
                      paragraph: { paragraphStyle: { suggestedBulletChanges: { nested: {} } } },
                    },
                  },
                },
              ],
            },
            inlineObjects: { image: { suggestedInsertionId: 'object' } },
            suggestedDocumentStyleChanges: { page: {} },
          },
        },
      ],
    }
    assert.deepEqual(
      suggestionHashesIn(document).sort(),
      ['in-child-tab', 'row', 'cell', 'text', 'other', 'paragraph', 'nested', 'object', 'page']
        .map(hashSuggestionId)
        .sort(),
    )
  })

  it('takes no other field for a suggestion', () => {
    assert.deepEqual(
      suggestionHashesIn({
        headingId: 'h.1',
        suggestedIdle: 'x',
        tabs: [{ textRun: { content: 'suggestedInsertionIds' } }],
      }),
      [],
    )
  })
})

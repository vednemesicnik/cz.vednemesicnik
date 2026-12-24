import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type CommentDigest,
  digestIdentity,
  digestsByAuthor,
  type ReadArticle,
  toldArticles,
} from './comment-digests.ts'

const TEREZA = 'tereza.vlkova@external.test'
const JAN = 'jan.novotny@external.test'
const LUCIE = 'lucie.kralova@external.test'

function read(
  id: string,
  authorEmails: string[],
  {
    itemIds = ['comment'],
    known = [],
    suggestionHashes = [],
  }: { itemIds?: string[]; known?: string[]; suggestionHashes?: string[] } = {},
): ReadArticle {
  return {
    article: {
      authorEmails,
      docId: `doc-${id}`,
      id,
      issueName: 'VDM_2026_6',
      name: id,
      reportedUntil: Temporal.Instant.from('2026-12-14T08:00:00Z'),
      suggestionHashes: known,
    },
    news: { itemIds, suggestionHashes },
  }
}

function idsOf(articles: readonly ReadArticle[]): string[] {
  return articles.map(({ article }) => article.id)
}

/** The articles told of when the mail service answers each address so. */
function told(
  articles: ReadArticle[],
  answers: Record<string, 'refused' | 'unconfirmed'>,
): string[] {
  let digests = digestsByAuthor(articles)
  let answered = (answer?: string) =>
    new Set<CommentDigest>(digests.filter(({ email }) => answers[email] === answer))
  return idsOf(
    toldArticles(articles, digests, { confirmed: answered(), refused: answered('refused') }),
  )
}

describe('digestsByAuthor', () => {
  it('puts all the news of one address into one digest, whatever its capitals', () => {
    let digests = digestsByAuthor([
      read('first', [TEREZA, JAN, TEREZA.toUpperCase()]),
      read('nothing-new', [TEREZA], { itemIds: [], known: ['a1'], suggestionHashes: ['a1'] }),
      read('second', ['Tereza.Vlkova@external.test'], {
        itemIds: [],
        known: ['a1'],
        suggestionHashes: ['a1', 'b2'],
      }),
    ])
    assert.deepEqual(
      digests.map(({ articles, email }) => [email, idsOf(articles)]),
      [
        [TEREZA, ['first', 'second']],
        [JAN, ['first']],
      ],
    )
  })
})

describe('digestIdentity', () => {
  it('is the text the script writes for the same digest', () => {
    /* The answer of `build-digest-idempotency-value.gs`. */
    let digest = {
      articles: [
        read('cm9zz0000000000000000002', [], { itemIds: ['AAAB', 'AAAA'] }),
        read('cm9aa0000000000000000001', [], {
          itemIds: [],
          known: ['b2'],
          suggestionHashes: ['z9', 'b2', 'a1'],
        }),
      ],
      email: 'L.Kralova@external.test',
    }
    assert.equal(
      digestIdentity(digest),
      '["l.kralova@external.test",[["cm9aa0000000000000000001",[],["a1","z9"]],["cm9zz0000000000000000002",["AAAA","AAAB"],[]]]]',
    )
  })
})

describe('toldArticles', () => {
  it('takes the articles with nothing new and those whose every author was told', () => {
    let articles = [
      read('told', [TEREZA]),
      read('nothing-new', [JAN], { itemIds: [] }),
      read('unconfirmed', [LUCIE, JAN]),
      read('without-authors', []),
    ]
    assert.deepEqual(told(articles, { [LUCIE]: 'unconfirmed' }), [
      'told',
      'nothing-new',
      'without-authors',
    ])
  })

  it('keeps back every article joined to an unconfirmed one through their authors', () => {
    let articles = [
      read('unconfirmed', [LUCIE, JAN]),
      read('through-jan', [JAN, TEREZA]),
      read('through-tereza', [TEREZA]),
      read('apart', ['petr.maly@external.test']),
    ]
    assert.deepEqual(told(articles, { [LUCIE]: 'unconfirmed' }), ['apart'])
  })

  it('keeps back only the articles of a refused address', () => {
    let articles = [
      read('refused', [LUCIE, JAN]),
      read('through-jan', [JAN, TEREZA]),
      read('through-tereza', [TEREZA]),
    ]
    assert.deepEqual(told(articles, { [LUCIE]: 'refused' }), ['through-jan', 'through-tereza'])
    assert.deepEqual(told(articles, { [LUCIE]: 'refused', [TEREZA]: 'unconfirmed' }), [])
  })
})

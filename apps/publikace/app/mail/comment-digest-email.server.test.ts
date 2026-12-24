import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { CommentDigest, ReadArticle } from '../domain/comment-digests.ts'
import { textOf } from '../plain-text.ts'
import { commentDigestEmail } from './comment-digest-email.server.ts'

const AT = Temporal.Instant.from('2026-12-14T23:30:00Z')

function read(id: string, name: string, news: ReadArticle['news']): ReadArticle {
  return {
    article: {
      authorEmails: [],
      docId: `doc-${id}`,
      id,
      issueName: 'VDM_2026_6',
      name,
      reportedUntil: AT.subtract({ hours: 3 }),
      suggestionHashes: [],
    },
    news,
  }
}

const ONE: CommentDigest = {
  articles: [read('one', 'Kavárna <v> knihovně', { itemIds: ['AAAA'], suggestionHashes: [] })],
  email: 'tereza.vlkova@external.test',
}

describe('commentDigestEmail (20e)', () => {
  it('names the one article, links its Doc and says nothing of what was written', () => {
    let message = commentDigestEmail(ONE, AT)
    assert.equal(message.to, 'tereza.vlkova@external.test')
    assert.equal(message.name, 'Publikace Vedneměsíčník')
    /* Already the 15th in Prague. */
    assert.equal(message.subject, 'Nové připomínky ke článku „Kavárna <v> knihovně“ – 15. 12. 2026')
    assert.equal(
      textOf(message.htmlBody).trim(),
      'Nové připomínky ke článku „Kavárna <v> knihovně“ – 15. 12. 2026 Dobrý den, v dokumentu vašeho článku přibyly připomínky. Kavárna <v> knihovně Vydání VDM_2026_6 Otevřít dokument Projděte si prosím připomínky přímo v dokumentu. Pokud chcete reagovat, můžete tam také odpovědět. S pozdravem Vedneměsíčník Dotazy k textu pište přímo do komentářů v dokumentu. S ostatními dotazy se obraťte na šéfredakci. Vedneměsíčník, z. s. IČO: 22851356 Souhrnné upozornění posíláme jen tehdy, když v některém z vašich článků přibudou nové připomínky.',
    )
    assert.ok(
      message.htmlBody.includes(
        '<a href="https://docs.google.com/document/d/doc-one/edit" aria-label="Otevřít dokument „Kavárna &lt;v&gt; knihovně“"',
      ),
    )
  })

  it('puts several articles under a subject that names none', () => {
    let second = read('two', 'Noční autobusy', { itemIds: ['BBBB'], suggestionHashes: [] })
    let message = commentDigestEmail({ ...ONE, articles: [...ONE.articles, second] }, AT)
    assert.equal(message.subject, 'Nové připomínky k vašim článkům – 15. 12. 2026')
    let text = textOf(message.htmlBody)
    assert.ok(text.includes('v dokumentech vašich článků přibyly připomínky.'))
    assert.ok(text.indexOf('Kavárna') < text.indexOf('Noční autobusy'))
  })

  it('goes under the key the script made for the same digest', () => {
    /* The answer of the script's `build-digest-idempotency-value.gs`, hashed as its Toolkit does. */
    let message = commentDigestEmail(
      {
        articles: [
          read('cm9zz0000000000000000002', 'A', {
            itemIds: ['AAAB', 'AAAA'],
            suggestionHashes: [],
          }),
          read('cm9aa0000000000000000001', 'B', { itemIds: [], suggestionHashes: ['z9', 'a1'] }),
        ],
        email: 'L.Kralova@external.test',
      },
      AT,
    )
    assert.equal(
      message.idempotencyKey,
      'article-comments:97782d36264df3bfd273600ceb4d7484ca9f2356f792dfd8dfe85484d5cb528c',
    )
  })
})

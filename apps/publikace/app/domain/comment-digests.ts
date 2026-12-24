/**
 * Who is told of what is new in the articles' Docs: one e-mail to each author with all of their
 * articles that have something new (`20e`), and which articles count as told once the mail
 * service confirmed the e-mails.
 */

import type { DocNews } from './comment-news.ts'

/** An article of an open issue, with how far its authors were told of its Doc. */
export type CommentedArticle = {
  /** In the order of the article's form. */
  authorEmails: readonly string[]
  docId: string
  id: string
  issueName: string
  name: string
  /** When the run that last told every author started, or the article's creation before any did. */
  reportedUntil: Temporal.Instant
  /** The hashed IDs of the suggestions already told of. */
  suggestionHashes: readonly string[]
}

/** An article whose Doc a run read. */
export type ReadArticle = { article: CommentedArticle; news: DocNews }

export type CommentDigest = {
  /** In the order the articles were read. */
  articles: readonly ReadArticle[]
  /** As the first of the articles writes it. */
  email: string
}

function newSuggestionHashes({ article, news }: ReadArticle): string[] {
  let known = new Set(article.suggestionHashes)
  return news.suggestionHashes.filter((hash) => !known.has(hash))
}

function hasNews(read: ReadArticle): boolean {
  return read.news.itemIds.length > 0 || newSuggestionHashes(read).length > 0
}

/** One digest an address, however each article's form writes its capitals. */
export function digestsByAuthor(read: readonly ReadArticle[]): CommentDigest[] {
  let byAddress = new Map<string, { articles: ReadArticle[]; email: string }>()
  for (let each of read.filter(hasNews)) {
    for (let email of each.article.authorEmails) {
      let address = email.toLowerCase()
      let digest = byAddress.get(address) ?? { articles: [], email }
      if (!digest.articles.includes(each)) digest.articles.push(each)
      byAddress.set(address, digest)
    }
  }
  return [...byAddress.values()]
}

/**
 * What the idempotency key of a digest is made of: the address and the IDs of what is new in each
 * article, all of it sorted. The e-mail names only the articles, so a key made of its text would
 * keep back a new comment on an article already told of. `SCRIPT__Publication__Article_Comments`
 * writes the same text, so a digest either of them sent is not sent again by the other.
 */
export function digestIdentity(digest: CommentDigest): string {
  let articles = digest.articles
    .map((read) => ({
      id: read.article.id,
      itemIds: [...read.news.itemIds].sort(),
      suggestionHashes: newSuggestionHashes(read).sort(),
    }))
    .sort((first, second) => (first.id < second.id ? -1 : 1))
    .map(({ id, itemIds, suggestionHashes }) => [id, itemIds, suggestionHashes])
  return JSON.stringify([digest.email.toLowerCase(), articles])
}

/** What the mail service said of the digests; one in neither set may still be sent. */
export type DigestAnswers = {
  confirmed: ReadonlySet<CommentDigest>
  /** Those to an address it takes for none, however often it is asked. */
  refused: ReadonlySet<CommentDigest>
}

/**
 * The articles that need not be told of again: those with nothing new, and those whose every
 * digest was confirmed. An article that shares a digest with one still to be told of waits with it.
 * The next run then puts the same digests together under the same idempotency keys, and an author
 * who got theirs is not mailed again.
 *
 * A refused digest keeps back its own articles alone. It is refused until somebody mends the
 * address, and the articles joined to it through other authors would wait for that with it.
 */
export function toldArticles(
  read: readonly ReadArticle[],
  digests: readonly CommentDigest[],
  { confirmed, refused }: DigestAnswers,
): ReadArticle[] {
  let waiting = new Set<ReadArticle>()
  let open = digests.filter((digest) => !confirmed.has(digest) && !refused.has(digest))
  let rest = digests.filter((digest) => confirmed.has(digest))
  while (open.length > 0) {
    for (let digest of open) for (let each of digest.articles) waiting.add(each)
    open = rest.filter((digest) => digest.articles.some((each) => waiting.has(each)))
    rest = rest.filter((digest) => !open.includes(digest))
  }
  for (let digest of refused) for (let each of digest.articles) waiting.add(each)
  return read.filter((each) => !waiting.has(each))
}

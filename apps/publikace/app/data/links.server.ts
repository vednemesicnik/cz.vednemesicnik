import { getRandomValues } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  LINK_KEY_ALPHABET,
  LINK_KEY_LENGTH,
  type Link,
  type LinkKind,
  type LinkUsage,
} from '../domain/link.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { artworkGroups, issues, links, type LinksRow } from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The shared links in the app's database (`02a`). An issue's link for new articles comes into
 * being when the issue is complete and is replaced, never edited; an article's link for its
 * artworks comes into being with the article, and an artwork group's with the group.
 */

export type LinkStore = {
  /** The issue's valid link for new articles, created when it has none. */
  ensureArticleLink(issueId: string, at: Temporal.Instant): Promise<Link>
  findByKey(key: string): Promise<Link | null>
  /** The issue's valid link for new articles, if any. */
  articleLinkOf(issueId: string): Promise<Link | null>
  /** Every issue's valid link for new articles, by the issue's ID, for the overview (`11a`). */
  articleLinksByIssue(): Promise<Map<string, Link>>
  /** Each created article's link for its artworks, by the article's ID. */
  artworksLinksOf(issueId: string): Promise<Map<string, Link>>
  /**
   * Revokes the valid link and issues a new one, in one transaction (`02d`), while the valid link
   * is still the one the dialog showed.
   */
  renew(issueId: string, shownKey: string, at: Temporal.Instant): Promise<RenewOutcome>
  /** The same for an artwork group's link, in an open issue and a group not removed (`02g`). */
  renewGroupLink(renewal: {
    at: Temporal.Instant
    groupId: string
    shownKey: string
  }): Promise<GroupLinkRenewOutcome>
  /** How many articles came through the link, and when the last did. */
  usage(linkId: string): Promise<LinkUsage>
}

/**
 * What a renewal came to. `changed-meanwhile` is a valid link other than the one the dialog showed:
 * another editor-in-chief renewed it first, and a second renewal would revoke the link they may be
 * sending right now, so nothing is written.
 */
export type RenewOutcome = { kind: 'renewed'; link: Link } | { kind: 'changed-meanwhile' }

/** A group's renewal (`02g`), which also refuses a removed group and a closed issue. */
export type GroupLinkRenewOutcome =
  | RenewOutcome
  | { kind: 'gone' }
  | { issueName: string; kind: 'closed' }

/*
 * 248 is the largest multiple of 62 a byte reaches, so a byte at or above it is drawn again rather
 * than folded back in, which would make the first eight characters likelier than the rest.
 */
const FAIR_LIMIT = 256 - (256 % LINK_KEY_ALPHABET.length)

/** Twelve characters of the alphabet from the system's cryptographic random source. */
export function newLinkKey(): string {
  let key = ''
  while (key.length < LINK_KEY_LENGTH) {
    for (let byte of getRandomValues(new Uint8Array(16))) {
      if (byte < FAIR_LIMIT && key.length < LINK_KEY_LENGTH) {
        key += LINK_KEY_ALPHABET[byte % LINK_KEY_ALPHABET.length]
      }
    }
  }
  return key
}

export function toLink(row: LinksRow): Link {
  return {
    articleId: row.article_id,
    createdAt: Temporal.Instant.from(row.created_at),
    groupId: row.group_id,
    id: row.id,
    issueId: row.issue_id,
    key: row.key,
    kind: row.kind,
    revokedAt: optionalInstant(row.revoked_at),
  }
}

async function validArticleLink(database: Database, issueId: string): Promise<Link | null> {
  let row = await database.findOne(links, {
    where: { issue_id: issueId, kind: 'article', revoked_at: null },
  })
  return row === null ? null : toLink(row)
}

/** Inserts a link with a fresh key, within whatever transaction `transaction` is. */
export async function insertLink(
  transaction: Database,
  link: {
    articleId: string | null
    at: Temporal.Instant
    /** The artwork group an artworks link uploads to, in place of an article (cz.vednemesicnik.publikace#133). */
    groupId?: string
    issueId: string
    kind: LinkKind
  },
): Promise<Link> {
  let row = await transaction.create(
    links,
    {
      article_id: link.articleId,
      created_at: stamp(link.at),
      group_id: link.groupId ?? null,
      id: newRowId(),
      issue_id: link.issueId,
      key: newLinkKey(),
      kind: link.kind,
    },
    { returnRow: true },
  )
  return toLink(row)
}

/** The issue's valid link for new articles, created when it has none, within `transaction`. */
export async function ensureArticleLinkIn(
  transaction: Database,
  issueId: string,
  at: Temporal.Instant,
): Promise<Link> {
  return (
    (await validArticleLink(transaction, issueId)) ??
    insertLink(transaction, { articleId: null, at, issueId, kind: 'article' })
  )
}

export function createLinkStore(database: Database): LinkStore {
  return {
    articleLinkOf(issueId) {
      return validArticleLink(database, issueId)
    },

    async articleLinksByIssue() {
      let rows = await database.findMany(links, { where: { kind: 'article', revoked_at: null } })
      return new Map(rows.map((row) => [row.issue_id, toLink(row)]))
    },

    async artworksLinksOf(issueId) {
      let rows = await database.findMany(links, {
        where: { issue_id: issueId, kind: 'artworks', revoked_at: null },
      })
      let byArticle = new Map<string, Link>()
      for (let row of rows) {
        if (row.article_id !== null) byArticle.set(row.article_id, toLink(row))
      }
      return byArticle
    },

    ensureArticleLink(issueId, at) {
      return oneAtATime(database, () =>
        database.transaction((transaction) => ensureArticleLinkIn(transaction, issueId, at)),
      )
    },

    async findByKey(key) {
      let row = await database.findOne(links, { where: { key } })
      return row === null ? null : toLink(row)
    },

    renew(issueId, shownKey, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<RenewOutcome> => {
          let valid = await validArticleLink(transaction, issueId)
          if (valid === null || valid.key !== shownKey) return { kind: 'changed-meanwhile' }
          await transaction.update(links, valid.id, { revoked_at: stamp(at) })
          let link = await insertLink(transaction, {
            articleId: null,
            at,
            issueId,
            kind: 'article',
          })
          return { kind: 'renewed', link }
        }),
      )
    },

    renewGroupLink({ at, groupId, shownKey }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<GroupLinkRenewOutcome> => {
          let group = await transaction.find(artworkGroups, groupId)
          if (group === null || group.created_at === null || group.removed_at !== null) {
            return { kind: 'gone' }
          }
          let issue = await transaction.find(issues, group.issue_id)
          if (issue === null) return { kind: 'gone' }
          if (issue.closed_at !== null) return { issueName: issue.name, kind: 'closed' }
          let valid = await transaction.findOne(links, {
            where: { group_id: groupId, revoked_at: null },
          })
          if (valid === null || valid.key !== shownKey) return { kind: 'changed-meanwhile' }
          await transaction.update(links, valid.id, { revoked_at: stamp(at) })
          let link = await insertLink(transaction, {
            articleId: null,
            at,
            groupId,
            issueId: issue.id,
            kind: 'artworks',
          })
          return { kind: 'renewed', link }
        }),
      )
    },

    async usage(linkId) {
      /* In SQL, because the builder has no `max`. */
      let result = await database.exec(
        sql`SELECT count(*) AS count, max(created_at) AS last_at
            FROM articles
            WHERE link_id = ${linkId} AND created_at IS NOT NULL AND removed_at IS NULL`,
      )
      let usage = readRow('articles', result.rows?.[0] ?? {})
      return { count: usage.integer('count'), lastAt: usage.optionalStamp('last_at') }
    },
  }
}

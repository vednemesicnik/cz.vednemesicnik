import {
  type CommentEntry,
  type CommentThread,
  type DocNews,
  hashSuggestionId,
  newItemIds,
} from '../domain/comment-news.ts'
import { createAnswerReader } from './answer-reader.server.ts'
import { createDriveCall, DOCS_ENDPOINT, FILES_ENDPOINT } from './http.server.ts'
import { type Json, list, text } from './strict-json.ts'

/**
 * What is written beside the text of an article's Doc: its comments from the Drive API, its open
 * suggestions from the Docs API. Only IDs and hashes leave this module. The text of a comment is in
 * memory while an answer is read, and never in a log.
 */
export type DocComments = {
  /**
   * Whether any suggestion waits to be accepted or rejected, one of formatting included; `null`
   * when Google did not answer in full, which is never the same as none.
   */
  hasOpenSuggestions(docId: string): Promise<boolean | null>
  /** `null` when Google did not answer in full, which is never the same as nothing new. */
  newsOf(docId: string, since: Temporal.Instant): Promise<DocNews | null>
}

export type DocCommentsOptions = {
  accessToken: string
  fetch?: typeof globalThis.fetch
}

const COMMENT_FIELDS =
  'nextPageToken,comments(id,content,createdTime,deleted,resolved,replies(id,content,createdTime,deleted))'

/**
 * The document's ID beside the suggestions: a Doc without any answers without the list, and only the
 * ID tells that answer from one Google left short. Google's summary of a suggestion quotes the text,
 * so it is not asked for.
 */
const SUGGESTION_FIELDS = 'documentId,suggestions(suggestionId,status)'

/** The list keeps a suggestion after somebody decided about it. A status not known here is open. */
const CLOSED_STATUSES: ReadonlySet<unknown> = new Set(['ACCEPTED', 'REJECTED'])

function commentEntry(entry: Json): CommentEntry {
  return {
    content: typeof entry['content'] === 'string' ? entry['content'] : '',
    createdAt: Temporal.Instant.from(text(entry['createdTime'])),
    id: text(entry['id']),
    isDeleted: entry['deleted'] === true,
  }
}

function commentThread(comment: Json): CommentThread {
  return {
    ...commentEntry(comment),
    isResolved: comment['resolved'] === true,
    replies: list(comment['replies']).map(commentEntry),
  }
}

export function createDocComments(options: DocCommentsOptions): DocComments {
  let answerOf = createAnswerReader(
    createDriveCall(options.accessToken, options.fetch ?? globalThis.fetch),
  )

  /**
   * The threads that moved after `since`: a reply moves its comment too, so an old comment with a
   * new reply is among them.
   */
  async function threadsSince(
    docId: string,
    since: Temporal.Instant,
  ): Promise<CommentThread[] | null> {
    let threads: CommentThread[] = []
    let pageToken: string | null = null
    do {
      let url = new URL(`${FILES_ENDPOINT}/${encodeURIComponent(docId)}/comments`)
      url.searchParams.set('fields', COMMENT_FIELDS)
      url.searchParams.set('pageSize', '100')
      url.searchParams.set('startModifiedTime', since.toString())
      if (pageToken !== null) url.searchParams.set('pageToken', pageToken)
      let page: { next: string | null; threads: CommentThread[] } | null = await answerOf(
        'the comments of a Doc were not read',
        url,
        (body) => ({
          next: body['nextPageToken'] === undefined ? null : text(body['nextPageToken']),
          threads: list(body['comments']).map(commentThread),
        }),
      )
      if (page === null) return null
      threads.push(...page.threads)
      pageToken = page.next
    } while (pageToken !== null)
    return threads
  }

  /**
   * The hashed ID of every open suggestion, whatever it touches. The API lists them only beside the
   * comments, and those only with the tabs and the suggestions shown in the text (log 0206).
   */
  function suggestionsOf(docId: string): Promise<string[] | null> {
    let url = new URL(`${DOCS_ENDPOINT}/${encodeURIComponent(docId)}`)
    url.searchParams.set('commentsViewMode', 'COMMENTS_VIEW_MODE_INCLUDED')
    url.searchParams.set('fields', SUGGESTION_FIELDS)
    url.searchParams.set('includeTabsContent', 'true')
    url.searchParams.set('prettyPrint', 'false')
    url.searchParams.set('suggestionsViewMode', 'SUGGESTIONS_INLINE')
    return answerOf('the suggestions of a Doc were not read', url, (body) => {
      text(body['documentId'])
      let open = list(body['suggestions']).filter(
        (suggestion) => !CLOSED_STATUSES.has(suggestion['status']),
      )
      return [
        ...new Set(open.map((suggestion) => hashSuggestionId(text(suggestion['suggestionId'])))),
      ]
    })
  }

  return {
    async hasOpenSuggestions(docId) {
      let suggestions = await suggestionsOf(docId)
      return suggestions === null ? null : suggestions.length > 0
    },

    async newsOf(docId, since) {
      let threads = await threadsSince(docId, since)
      if (threads === null) return null
      let suggestionHashes = await suggestionsOf(docId)
      if (suggestionHashes === null) return null
      return { itemIds: newItemIds(threads, since), suggestionHashes }
    },
  }
}

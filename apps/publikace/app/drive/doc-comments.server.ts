import {
  type CommentEntry,
  type CommentThread,
  type DocNews,
  newItemIds,
  suggestionHashesIn,
} from '../domain/comment-news.ts'
import {
  createDriveCall,
  describe,
  DOCS_ENDPOINT,
  FILES_ENDPOINT,
  readJson,
} from './http.server.ts'
import { logDriveFailure } from './log.server.ts'

/**
 * What is new in an article's Doc for its authors: its comments from the Drive API, its open
 * suggestions from the Docs API. Only IDs and hashes leave this module. The text of a comment and
 * of the document is in memory while an answer is read, and never in a log.
 */
export type DocComments = {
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
 * Every part of a tab a suggestion can stand in, and nothing else of the document. The parts
 * cannot be asked for by their suggestions alone: tables and tabs nest to any depth, and a mask
 * names each level.
 */
const DOCUMENT_FIELDS =
  'tabs(childTabs,documentTab(body,dropdownDefinitions,footers,footnotes,headers,inlineObjects,lists,positionedObjects,suggestedDocumentStyleChanges,suggestedNamedStylesChanges))'

type Json = Record<string, unknown>

function record(value: unknown): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('expected an object')
  }
  return value as Json
}

/** A list Google leaves out when it is empty. */
function list(value: unknown): Json[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new TypeError('expected a list')
  return value.map(record)
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('expected a text')
  return value
}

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
  let call = createDriveCall(options.accessToken, options.fetch ?? globalThis.fetch)

  /** What `read` makes of the answer, or `null` after logging why there is none. */
  async function answerOf<Answer>(
    what: string,
    url: URL,
    read: (body: Json) => Answer,
  ): Promise<Answer | null> {
    let response = await call(what, url)
    if (response === null) return null
    if (!response.ok) {
      logDriveFailure(what, describe(response, await readJson(response)))
      return null
    }
    try {
      return read(record(await response.json()))
    } catch {
      /* Without the error's own message: a parser quotes the text it stopped at. */
      logDriveFailure(what, 'the answer was cut short or not in the expected shape')
      return null
    }
  }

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

  function suggestionsOf(docId: string): Promise<string[] | null> {
    let url = new URL(`${DOCS_ENDPOINT}/${encodeURIComponent(docId)}`)
    url.searchParams.set('fields', DOCUMENT_FIELDS)
    url.searchParams.set('includeTabsContent', 'true')
    url.searchParams.set('prettyPrint', 'false')
    url.searchParams.set('suggestionsViewMode', 'SUGGESTIONS_INLINE')
    return answerOf('the suggestions of a Doc were not read', url, (body) => {
      /* A Doc always has a tab: an answer without one would read as every suggestion closed. */
      if (!Array.isArray(body['tabs'])) throw new TypeError('expected tabs')
      return suggestionHashesIn(body)
    })
  }

  return {
    async newsOf(docId, since) {
      let threads = await threadsSince(docId, since)
      if (threads === null) return null
      let suggestionHashes = await suggestionsOf(docId)
      if (suggestionHashes === null) return null
      return { itemIds: newItemIds(threads, since), suggestionHashes }
    },
  }
}

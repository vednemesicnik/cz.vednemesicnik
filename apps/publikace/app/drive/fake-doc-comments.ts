/**
 * The comments and suggestions of the fake Docs, answered as the Drive and the Docs API answer
 * them (`fake-drive.server.ts`).
 */

type FakeEntry = { at: Temporal.Instant; content: string; id: string; isDeleted: boolean }

type FakeThread = FakeEntry & { docId: string; isResolved: boolean; replies: FakeEntry[] }

export type FakeDocComments = {
  /** The page of `comments.list` a call asks for. */
  answerComments(docId: string, url: URL): Response
  /**
   * `documents.get` of a Doc with this text: the list of its suggestions, or the text without them,
   * as the call asks.
   */
  answerDocument(docId: string, doc: { content: string; revisionId: string }, url: URL): Response
  /** A comment written at `at`; its ID. */
  comment(docId: string, content: string, at: Temporal.Instant): string
  /** A suggestion taken or turned down, which the Docs API goes on listing with its status. */
  close(docId: string, suggestionId: string, status?: 'ACCEPTED' | 'REJECTED'): void
  /** Every open suggestion of the Doc taken or turned down at once. */
  closeAll(docId: string, status?: 'ACCEPTED' | 'REJECTED'): void
  /** Deletes a comment or a reply, which Drive then lists without its content. */
  delete(id: string): void
  reply(commentId: string, content: string, at: Temporal.Instant): string
  resolve(commentId: string): void
  /** An open suggestion with this ID. */
  suggest(docId: string, suggestionId: string): void
}

type FakeStatus = 'ACCEPTED' | 'OPEN' | 'REJECTED'

/* Fewer than Drive's 100, so a test meets a second page with a handful of comments. */
const PAGE_SIZE = 3

/** `a,b(c,d)` as each field with the mask of what is asked for in it, or `null` for all of it. */
function fieldsOf(mask: string): Map<string, string | null> {
  let fields = new Map<string, string | null>()
  let depth = 0
  let field = ''
  for (let character of `${mask},`) {
    if (character === ')') depth -= 1
    if (character === ',' && depth === 0) {
      let open = field.indexOf('(')
      if (open === -1) fields.set(field, null)
      else fields.set(field.slice(0, open), field.slice(open + 1, -1))
      field = ''
    } else field += character
    if (character === '(') depth += 1
  }
  return fields
}

function masked(value: unknown, mask: string | null): unknown {
  if (mask === null || typeof value !== 'object' || value === null) return value
  if (Array.isArray(value)) return value.map((each) => masked(each, mask))
  let fields = fieldsOf(mask)
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => fields.has(name))
      .map(([name, inner]) => [name, masked(inner, fields.get(name) ?? null)]),
  )
}

/** Only what the call's `fields` ask for. Drive refuses a list of comments asked for without. */
function answer(url: URL, body: unknown): Response {
  let mask = url.searchParams.get('fields')
  if (mask === null) return refusal("the 'fields' parameter is required")
  return Response.json(masked(body, mask))
}

function refusal(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 })
}

/** A tab with this text. */
function tabWith(content: string): object {
  return {
    childTabs: [],
    documentTab: { body: { content: [{ paragraph: { elements: [{ textRun: { content } }] } }] } },
    tabProperties: { title: 'Text' },
  }
}

export function createFakeDocComments(): FakeDocComments {
  let threads: FakeThread[] = []
  let suggestions = new Map<string, Map<string, FakeStatus>>()
  let next = 1

  function entry(content: string, at: Temporal.Instant): FakeEntry {
    return { at, content, id: `fake-comment-${next++}`, isDeleted: false }
  }

  function shown({ at, content, id, isDeleted }: FakeEntry) {
    if (isDeleted) return { createdTime: at.toString(), deleted: true, id }
    return { content, createdTime: at.toString(), deleted: false, id }
  }

  function movedAt(thread: FakeThread): Temporal.Instant {
    return thread.replies.at(-1)?.at ?? thread.at
  }

  return {
    answerComments(docId, url) {
      let since = Temporal.Instant.from(url.searchParams.get('startModifiedTime') ?? '')
      let start = Number(url.searchParams.get('pageToken') ?? 0)
      let moved = threads.filter(
        (thread) => thread.docId === docId && Temporal.Instant.compare(movedAt(thread), since) >= 0,
      )
      let end = start + PAGE_SIZE
      return answer(url, {
        comments: moved.slice(start, end).map((thread) => ({
          ...shown(thread),
          replies: thread.replies.map(shown),
          resolved: thread.isResolved,
        })),
        nextPageToken: end < moved.length ? String(end) : undefined,
      })
    },
    answerDocument(docId, { content, revisionId }, url) {
      let hasList = url.searchParams.get('commentsViewMode') === 'COMMENTS_VIEW_MODE_INCLUDED'
      let mode = url.searchParams.get('suggestionsViewMode')
      if (
        url.searchParams.get('includeTabsContent') !== 'true' ||
        mode !== (hasList ? 'SUGGESTIONS_INLINE' : 'PREVIEW_WITHOUT_SUGGESTIONS')
      ) {
        return refusal('the fake gives the list of suggestions or the tabs without them')
      }
      let listed = [...(suggestions.get(docId) ?? [])].map(([suggestionId, status]) => ({
        status,
        suggestionId,
        summaryText: `Přidat „${content}“`,
      }))
      return answer(url, {
        documentId: docId,
        revisionId,
        suggestions: hasList && listed.length > 0 ? listed : undefined,
        tabs: [tabWith(content)],
        title: docId,
      })
    },
    close(docId, suggestionId, status = 'ACCEPTED') {
      let listed = suggestions.get(docId)
      if (listed?.get(suggestionId) === 'OPEN') listed.set(suggestionId, status)
    },
    closeAll(docId, status = 'ACCEPTED') {
      let listed = suggestions.get(docId) ?? new Map<string, FakeStatus>()
      for (let [id, each] of listed) if (each === 'OPEN') listed.set(id, status)
    },
    comment(docId, content, at) {
      let thread = { ...entry(content, at), docId, isResolved: false, replies: [] }
      threads.push(thread)
      return thread.id
    },
    delete(id) {
      let found = threads.flatMap((thread) => [thread, ...thread.replies])
      for (let each of found) if (each.id === id) each.isDeleted = true
    },
    reply(commentId, content, at) {
      let reply = entry(content, at)
      threads.find((thread) => thread.id === commentId)?.replies.push(reply)
      return reply.id
    },
    resolve(commentId) {
      for (let thread of threads) if (thread.id === commentId) thread.isResolved = true
    },
    suggest(docId, suggestionId) {
      suggestions.set(docId, (suggestions.get(docId) ?? new Map()).set(suggestionId, 'OPEN'))
    },
  }
}

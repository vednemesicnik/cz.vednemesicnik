/**
 * The comments and suggestions of the fake Docs, answered as the Drive and the Docs API answer
 * them (`fake-drive.server.ts`).
 */

type FakeEntry = { at: Temporal.Instant; content: string; id: string; isDeleted: boolean }

type FakeThread = FakeEntry & { docId: string; isResolved: boolean; replies: FakeEntry[] }

export type FakeDocComments = {
  /** The page of `comments.list` a call asks for. */
  answerComments(docId: string, url: URL): Response
  /** `documents.get` of a Doc with a text no suggestion touches beside its suggestions. */
  answerDocument(docId: string, url: URL): Response
  /** A comment written at `at`; its ID. */
  comment(docId: string, content: string, at: Temporal.Instant): string
  /** A suggestion taken or turned down: the Docs API stops naming it. */
  close(docId: string, suggestionId: string): void
  /** Deletes a comment or a reply, which Drive then lists without its content. */
  delete(id: string): void
  reply(commentId: string, content: string, at: Temporal.Instant): string
  resolve(commentId: string): void
  /** An open suggestion with this ID. */
  suggest(docId: string, suggestionId: string): void
}

/* Fewer than Drive's 100, so a test meets a second page with a handful of comments. */
const PAGE_SIZE = 3

export function createFakeDocComments(): FakeDocComments {
  let threads: FakeThread[] = []
  let suggestions = new Map<string, Set<string>>()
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
      return Response.json({
        comments: moved.slice(start, end).map((thread) => ({
          ...shown(thread),
          replies: thread.replies.map(shown),
          resolved: thread.isResolved,
        })),
        nextPageToken: end < moved.length ? String(end) : undefined,
      })
    },
    answerDocument(docId, url) {
      if (
        url.searchParams.get('includeTabsContent') !== 'true' ||
        url.searchParams.get('suggestionsViewMode') !== 'SUGGESTIONS_INLINE'
      ) {
        return Response.json(
          { error: { message: 'the fake shows inline tabs only' } },
          { status: 400 },
        )
      }
      let elements = [...(suggestions.get(docId) ?? [])].map((id) => ({
        textRun: { content: 'navržený text', suggestedInsertionIds: [id] },
      }))
      let content = [
        { paragraph: { elements: [{ textRun: { content: 'Text článku.' } }, ...elements] } },
      ]
      return Response.json({ tabs: [{ documentTab: { body: { content } } }] })
    },
    close: (docId, suggestionId) => void suggestions.get(docId)?.delete(suggestionId),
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
      suggestions.set(docId, (suggestions.get(docId) ?? new Set()).add(suggestionId))
    },
  }
}

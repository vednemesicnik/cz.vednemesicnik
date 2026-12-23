/**
 * What counts as new in an article's Doc for the comment digest: the comments and replies written
 * since the authors were last told, and the suggestions they were never told of.
 */

/** A comment or a reply as Drive lists it. */
export type CommentEntry = {
  content: string
  createdAt: Temporal.Instant
  id: string
  isDeleted: boolean
}

/** A comment with its replies; the whole thread is resolved or none of it. */
export type CommentThread = CommentEntry & {
  isResolved: boolean
  replies: readonly CommentEntry[]
}

/** What one reading of a Doc keeps of it: no text and no name. */
export type DocNews = {
  /** The IDs of the new comments and replies. */
  itemIds: readonly string[]
  /** The hashed ID of every open suggestion, told of or not. */
  suggestionHashes: readonly string[]
}

/** A deleted entry says nothing, and an empty one only resolves or reopens its thread. */
function isWorthTelling(entry: CommentEntry, since: Temporal.Instant): boolean {
  return (
    !entry.isDeleted &&
    Temporal.Instant.compare(entry.createdAt, since) > 0 &&
    entry.content.trim() !== ''
  )
}

/**
 * The comments and replies written after `since`, without the threads the editors resolved. An
 * author's own count too: Drive gives nobody's address, and a name tells no author from a namesake.
 */
export function newItemIds(threads: readonly CommentThread[], since: Temporal.Instant): string[] {
  return threads
    .filter((thread) => !thread.isDeleted && !thread.isResolved)
    .flatMap((thread) => [thread, ...thread.replies])
    .filter((entry) => isWorthTelling(entry, since))
    .map((entry) => entry.id)
}

/**
 * 32-bit FNV-1a in base 36, which only keeps the stored list short. The stored hashes were made
 * by it, so another hash would tell the authors of every open suggestion again.
 */
export function hashSuggestionId(id: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193) >>> 0
  }
  return hash.toString(36)
}

/* `suggestedInsertionIds`, `suggestedInsertionId`, `suggestedTextStyleChanges` and their like. */
const SUGGESTION_KEY = /^suggested\w*(?:Ids?|Changes)$/

function idsUnder(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.map(String)
  return typeof value === 'object' && value !== null ? Object.keys(value) : []
}

/**
 * The hashed ID of every open suggestion in a document of the Docs API, each once. The API lists
 * a suggestion nowhere: its ID stands wherever it touches the document, as a text, in a list, or
 * as the key of a map of changes.
 */
export function suggestionHashesIn(document: unknown): string[] {
  let ids = new Set<string>()
  function visit(node: unknown): void {
    if (typeof node !== 'object' || node === null) return
    for (let [key, value] of Object.entries(node)) {
      if (SUGGESTION_KEY.test(key)) for (let id of idsUnder(value)) ids.add(id)
      visit(value)
    }
  }
  visit(document)
  return [...new Set([...ids].map(hashSuggestionId))]
}

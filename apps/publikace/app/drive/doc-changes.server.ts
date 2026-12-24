import { createHash } from 'node:crypto'

import { comparableContent } from '../domain/doc-content.ts'
import { createAnswerReader } from './answer-reader.server.ts'
import { createDriveCall, DOCS_ENDPOINT, FILES_ENDPOINT } from './http.server.ts'
import { logDriveFailure } from './log.server.ts'
import { instant, list, text } from './strict-json.ts'

/**
 * Whether the text of a Doc is still the one its authors approved. The issue detail and the print
 * handoff both ask here, so they cannot answer differently about the same Doc.
 *
 * A comment, a rename and sharing make no revision, but a suggestion does, and so may its rejection.
 * The content without the suggestions is therefore compared with the one the version was marked with,
 * and the revisions say when a text that differs was edited. Without a content to compare, every later
 * revision counts as a change.
 *
 * The content is in memory while an answer is read. Only its hash leaves this module, and nothing of
 * it is logged.
 */
export type DocChanges = {
  changeSince(version: MarkedContent): Promise<DocChange>
  /** The content without suggestions. */
  contentOf(docId: string): Promise<DocContent>
}

/** A Doc as it was when its version was marked. */
export type MarkedContent = {
  /** The moment just before the PDF was made: a later revision may not be in it. */
  baseline: Temporal.Instant
  /** `null` when nothing was kept to compare with: every later revision is then a change. */
  contentHash: string | null
  docId: string
}

/**
 * `changed` with the time of the newest revision, `same` with the `revisionId` of the content that was
 * read, `null` when only the revisions were. `undated`: the text differs and Drive lists no revision
 * for it, as in the first minutes after an edit. `unavailable`: Google did not answer in full. Neither
 * of the last two is ever the same as an unchanged Doc.
 */
export type DocChange =
  | { at: Temporal.Instant; kind: 'changed' }
  | { kind: 'same'; revisionId: string | null }
  | { kind: 'unavailable' }
  | { kind: 'undated' }

/**
 * `hash` is `null` for a Doc with something the Docs API does not describe whole. Two readings with one
 * `revisionId` are of a Doc nobody touched between them, not even to take the change back. `readAt` is when
 * Google answered, by the clock its revisions are dated with, `null` when it did not say.
 */
export type DocContent =
  | { hash: string | null; kind: 'read'; readAt: Temporal.Instant | null; revisionId: string }
  | { kind: 'unavailable' }

export type DocChangesOptions = {
  accessToken: string
  fetch?: typeof globalThis.fetch
}

/** Everything a reader sees of a Doc; the parts beside the text are named from it. */
const CONTENT_FIELDS =
  'revisionId,tabs(childTabs,documentTab(body,documentStyle,footers,footnotes,headers,lists,namedStyles),tabProperties(iconEmoji,title))'

export function createDocChanges(options: DocChangesOptions): DocChanges {
  let answerOf = createAnswerReader(
    createDriveCall(options.accessToken, options.fetch ?? globalThis.fetch),
  )

  async function contentOf(docId: string): Promise<DocContent> {
    let url = new URL(`${DOCS_ENDPOINT}/${encodeURIComponent(docId)}`)
    url.searchParams.set('fields', CONTENT_FIELDS)
    url.searchParams.set('includeTabsContent', 'true')
    url.searchParams.set('prettyPrint', 'false')
    url.searchParams.set('suggestionsViewMode', 'PREVIEW_WITHOUT_SUGGESTIONS')
    let read = await answerOf('the content of a Doc was not read', url, (body, answeredAt) => ({
      content: comparableContent(body),
      readAt: answeredAt,
      revisionId: text(body['revisionId']),
    }))
    if (read === null) return { kind: 'unavailable' }
    let { content, readAt, revisionId } = read
    return {
      hash: content === null ? null : createHash('sha256').update(content).digest('hex'),
      kind: 'read',
      readAt,
      revisionId,
    }
  }

  /** The newest revision after `since`, `null` without one; `undefined` when Drive did not say. */
  async function newestRevisionSince(
    docId: string,
    since: Temporal.Instant,
  ): Promise<Temporal.Instant | null | undefined> {
    let newest: Temporal.Instant | null = null
    let pageToken: string | null = null
    do {
      let url = new URL(`${FILES_ENDPOINT}/${encodeURIComponent(docId)}/revisions`)
      url.searchParams.set('fields', 'nextPageToken,revisions(modifiedTime)')
      url.searchParams.set('pageSize', '1000')
      if (pageToken !== null) url.searchParams.set('pageToken', pageToken)
      let page: { next: string | null; times: Temporal.Instant[] } | null = await answerOf(
        'the revisions of a Doc were not read',
        url,
        (body) => {
          /* Every Doc has a revision: an answer without a list would read as one nobody edited. */
          if (!Array.isArray(body['revisions'])) throw new TypeError('expected revisions')
          return {
            next: body['nextPageToken'] === undefined ? null : text(body['nextPageToken']),
            times: list(body['revisions']).map((revision) => instant(revision['modifiedTime'])),
          }
        },
      )
      if (page === null) return undefined
      for (let at of page.times) {
        if (Temporal.Instant.compare(at, newest ?? since) > 0) newest = at
      }
      pageToken = page.next
    } while (pageToken !== null)
    return newest
  }

  return {
    async changeSince({ baseline, contentHash, docId }) {
      if (contentHash !== null) {
        let content = await contentOf(docId)
        if (content.kind === 'unavailable') return content
        if (content.hash === contentHash) return { kind: 'same', revisionId: content.revisionId }
      }
      let at = await newestRevisionSince(docId, baseline)
      if (at === undefined) return { kind: 'unavailable' }
      if (at !== null) return { at, kind: 'changed' }
      if (contentHash === null) return { kind: 'same', revisionId: null }
      logDriveFailure('a Doc was edited', 'its text differs and no later revision is listed')
      return { kind: 'undated' }
    },

    contentOf,
  }
}

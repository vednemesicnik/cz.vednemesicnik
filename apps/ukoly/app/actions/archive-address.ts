import { pageNumberOf } from '@vednemesicnik/server-kit/page-number.ts'

import { routes } from '../routes.ts'

/** What the archive shows, kept in its address. */
export type ArchiveView = {
  /** From 1. */
  page: number
  /** What is looked for in the titles; empty for the whole archive. */
  query: string
}

/** The query parameter of the search. */
export const SEARCH_PARAMETER = 'q'

export function archiveViewOf(parameters: URLSearchParams): ArchiveView {
  return {
    /* What is no page opens the first one, as in the other apps' lists. */
    page: pageNumberOf(parameters.get('page')) ?? 1,
    query: (parameters.get(SEARCH_PARAMETER) ?? '').replace(/\s+/g, ' ').trim(),
  }
}

/** The archive of the board with this key: its first page without `page`, and without a search no `q`. */
export function archiveHref(
  key: string,
  { page = 1, query = '' }: Partial<ArchiveView> = {},
): string {
  let search = new URLSearchParams()
  if (query !== '') search.set(SEARCH_PARAMETER, query)
  if (page > 1) search.set('page', String(page))
  let path = routes.archive.href({ key })
  return search.size === 0 ? path : `${path}?${search}`
}

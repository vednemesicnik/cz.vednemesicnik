import type { RosterState } from '../../domain/roster.ts'
import { routes } from '../../routes.ts'

/** What the list shows, kept in the address of the list and of every dialog over it (`16a`). */
export type ListView = { query: string; state: RosterState }

export function listViewOf({ url }: { url: URL }): ListView {
  return {
    query: (url.searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim(),
    state: url.searchParams.get('state') === 'former' ? 'former' : 'newsroom',
  }
}

/** An address under `/newsroom` that keeps the view. */
export function withView(path: string, { query, state }: ListView): string {
  let search = new URLSearchParams()
  if (state === 'former') search.set('state', state)
  if (query !== '') search.set('q', query)
  return search.size === 0 ? path : `${path}?${search}`
}

export function listHref(view: ListView): string {
  return withView(routes.newsroom.index.href(), view)
}

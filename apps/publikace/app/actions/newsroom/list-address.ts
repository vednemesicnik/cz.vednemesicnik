import type { RosterFilter } from '../../domain/roster.ts'
import { routes } from '../../routes.ts'

/** What the list shows, kept in the address of the list and of every dialog over it (`16a`). */
export type ListView = { query: string; state: RosterFilter }

/** A search as typed, its spaces put right. */
export function readQuery(value: string | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

export function listViewOf({ url }: { url: URL }): ListView {
  let state = url.searchParams.get('state')
  return {
    query: readQuery(url.searchParams.get('q')),
    state: state === 'former' || state === 'suggested' ? state : 'newsroom',
  }
}

/** An address under `/newsroom` that keeps the view. */
export function withView(path: string, { query, state }: ListView): string {
  let search = new URLSearchParams()
  if (state !== 'newsroom') search.set('state', state)
  if (query !== '') search.set('q', query)
  return search.size === 0 ? path : `${path}?${search}`
}

export function listHref(view: ListView): string {
  return withView(routes.newsroom.index.href(), view)
}

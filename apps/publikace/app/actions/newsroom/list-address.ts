import { pageNumberOf } from '@vednemesicnik/server-kit/page-number.ts'
import { plainLine } from '../../domain/public/plain-line.ts'
import type { RosterFilter, RosterPerson } from '../../domain/roster.ts'
import { routes } from '../../routes.ts'

/** What the list shows, kept in the address of the list and of every dialog over it (`16a`). */
export type ListView = {
  /** From 1; the proposals have one page (`16a`). */
  page: number
  query: string
  state: RosterFilter
}

/** A search as typed, its spaces put right and without invisible characters. */
export function readQuery(value: string | null): string {
  return plainLine(value ?? '')
}

export function listViewOf({ url }: { url: URL }): ListView {
  let sentState = url.searchParams.get('state')
  let state: RosterFilter =
    sentState === 'former' || sentState === 'suggested' ? sentState : 'newsroom'
  return {
    /* What is no page opens the first one rather than a 404 (`16y`). */
    page: state === 'suggested' ? 1 : (pageNumberOf(url.searchParams.get('page')) ?? 1),
    query: readQuery(url.searchParams.get('q')),
    state,
  }
}

/** An address under `/newsroom` that keeps the view, its page from the second one on. */
export function withView(path: string, { page, query, state }: ListView): string {
  let search = new URLSearchParams()
  if (state !== 'newsroom') search.set('state', state)
  if (query !== '') search.set('q', query)
  if (page > 1) search.set('page', String(page))
  return search.size === 0 ? path : `${path}?${search}`
}

export function listHref(view: ListView): string {
  return withView(routes.newsroom.index.href(), view)
}

/** The list with the person found by name, among those in the newsroom or outside it (`16g`). */
export function personHref({ isInNewsroom, name }: Pick<RosterPerson, 'isInNewsroom' | 'name'>) {
  return listHref({ page: 1, query: name, state: isInNewsroom ? 'newsroom' : 'former' })
}

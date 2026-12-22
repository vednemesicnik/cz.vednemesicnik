import { type ArtworkFilter, artworkFilterOf } from '../../domain/artwork.ts'
import type { Issue } from '../../domain/issue.ts'
import { routes } from '../../routes.ts'
import type { PageContext } from './render.tsx'

/**
 * The address of the detail with the artworks' filter, as `12a` keeps it, and the article whose
 * row is open (`12b`), scrolled to.
 */
export function detailHref(
  issue: Pick<Issue, 'name'>,
  filter: ArtworkFilter,
  openArticle?: string,
): string {
  let query = new URLSearchParams()
  if (filter !== 'all') query.set('artworks', filter)
  if (openArticle !== undefined) query.set('article', String(openArticle))
  let href = routes.issues.show.href({ name: issue.name })
  let search = query.size === 0 ? '' : `?${query}`
  return openArticle === undefined ? `${href}${search}` : `${href}${search}#article-${openArticle}`
}

export function filterOf(context: PageContext): ArtworkFilter {
  return artworkFilterOf(context.url.searchParams.get('artworks'))
}

/** `?artworks=` kept on the address of a dialog over the detail. */
export function withFilter(href: string, filter: ArtworkFilter): string {
  return filter === 'all' ? href : `${href}?artworks=${filter}`
}

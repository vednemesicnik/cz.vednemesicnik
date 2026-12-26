import { redirect } from 'remix/response/redirect'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { routes } from '../../routes.ts'
import { CHANGED_MESSAGE } from './link-words.ts'

/* The answers of the links' actions that do not draw the page. */

/** The anchor of a link's row. */
export function linkAnchor(id: string): string {
  return `link-${id}`
}

/** Odkazy with the section `key` being ordered (`15c`). */
export function orderHref(key: string): string {
  return `${routes.links.index.href()}?order=${key}`
}

/** Back to Odkazy, at `anchor` when given (`section-3`, `link-12`). */
export function backToLinks(anchor?: string): Response {
  let hash = anchor === undefined ? '' : `#${anchor}`
  return redirect(`${routes.links.index.href()}${hash}`, 303)
}

/**
 * A link that does not exist, or that the person may not keep: the same answer, so a link of a
 * section they cannot see leaks nothing (`security.md` § Who sees what).
 */
export function notFound(): Response {
  return new Response('Not Found', { status: 404 })
}

/**
 * A change refused because somebody changed the link or the person's right to it first: the page as
 * it is now, with why (product decision 12).
 */
export function changedMeanwhile(
  context: { get(key: unknown): unknown },
  anchor?: string,
): Response {
  flashToast(context, { message: CHANGED_MESSAGE, tone: 'error' })
  return backToLinks(anchor)
}

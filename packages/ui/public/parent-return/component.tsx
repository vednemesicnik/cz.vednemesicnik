import type { Handle } from 'remix/component'
import { clientEntry } from 'remix/component'

import { isFollowedHere } from '../dialog-opener.ts'
import { PARENT_LINK_ATTRIBUTE } from '../parent-link-attribute.ts'

/** Whether the page in the history right before this one is the one the link leads to. */
function isStepBack(href: string): boolean {
  let index = window.navigation.currentEntry?.index ?? 0
  return index > 0 && window.navigation.entries()[index - 1]?.url === href
}

function stepBack(event: MouseEvent): void {
  let link = (event.target as Element | null)?.closest?.(`a[${PARENT_LINK_ATTRIBUTE}]`)
  if (!(link instanceof HTMLAnchorElement)) return
  let isHere = isFollowedHere(event, { hasDownload: false, target: link.target })
  if (!isHere || !isStepBack(link.href)) return
  event.preventDefault()
  window.navigation.back()
}

/**
 * Makes `ParentLink` a step back where the page it leads to is the one somebody came from, so the
 * browser puts the window where it stood. Followed as a link, a long page would start at its top.
 * From anywhere else, and in a browser without the Navigation API, it stays a link. `AppShell`
 * draws it.
 */
export const ParentReturn = clientEntry(import.meta.url, function ParentReturn({ signal }: Handle) {
  if (typeof window !== 'undefined' && 'navigation' in window) {
    document.addEventListener('click', stepBack, { signal })
  }
  return () => <span hidden />
})

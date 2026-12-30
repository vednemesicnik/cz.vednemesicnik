import type { Handle } from 'remix/component'
import { clientEntry } from 'remix/component'

import { isFollowedHere } from '../dialog-opener.ts'
import { PARENT_LINK_ATTRIBUTE } from '../parent-link-attribute.ts'
import { isStepBack } from '../step-back.ts'

function stepBack(event: MouseEvent): void {
  let link = (event.target as Element | null)?.closest?.(`a[${PARENT_LINK_ATTRIBUTE}]`)
  if (!(link instanceof HTMLAnchorElement)) return
  let isHere = isFollowedHere(event, { hasDownload: false, target: link.target })
  let { navigation } = window
  if (!isHere || !isStepBack(link.href, navigation.entries(), navigation.currentEntry?.index))
    return
  event.preventDefault()
  navigation.back()
}

/**
 * Makes `ParentLink` a step back where the page it leads to is the one somebody came from, so the
 * browser puts the window where it stood. Followed as a link, a long page would start at its top.
 * From anywhere else, after a reload and in a browser without the Navigation API, it stays a link.
 * `AppShell` draws it.
 */
export const ParentReturn = clientEntry(import.meta.url, function ParentReturn({ signal }: Handle) {
  if (typeof window !== 'undefined' && 'navigation' in window) {
    document.addEventListener('click', stepBack, { signal })
  }
  return () => <span hidden />
})

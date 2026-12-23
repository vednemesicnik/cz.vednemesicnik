/** What a page under a dialog offers the focus once the dialog is closed (`DialogReturn`). */
export type DrawnDialogReturn = {
  /** Whether the page has the heading the focus falls back to. */
  hasHeading: boolean
  /** Whether the page has the island that returns the focus. */
  isDrawn: boolean
  /** What leads to the dialog's address, in the page's order. */
  openers: ('form' | 'item of a menu' | 'link')[]
}

/** Reads those parts out of a page's HTML, for the dialog at `address`. */
export function readDialogReturn(html: string, address: string): DrawnDialogReturn {
  let openers: DrawnDialogReturn['openers'] = []
  for (let match of html.matchAll(/<(a|form)\s[^>]*>/g)) {
    let [tag, name] = match
    let leadsTo = /\s(?:href|action)="([^"]*)"/.exec(tag)?.[1]?.replaceAll('&amp;', '&')
    if (leadsTo !== address || /\smethod="post"/i.test(tag)) continue
    let before = html.slice(0, match.index)
    let isInMenu = before.lastIndexOf('<details') > before.lastIndexOf('</details>')
    openers.push(isInMenu ? 'item of a menu' : name === 'form' ? 'form' : 'link')
  }
  return {
    hasHeading: /<main[\s>].*<h1[\s>]/s.test(html),
    isDrawn: html.includes('"DialogReturn"'),
    openers,
  }
}

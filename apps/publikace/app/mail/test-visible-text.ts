/**
 * What an e-mail reads as, for a test that compares it word for word: its tags gone, its entities
 * and its lines as text, and `~` for a no-break space, so a lost one shows.
 */
export function visibleText(html: string): string {
  return html
    .replaceAll(/<[^>]+>/g, ' ')
    .replaceAll(/&nbsp;|\u00a0/g, '~')
    .replaceAll(/\s+/g, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .trim()
}

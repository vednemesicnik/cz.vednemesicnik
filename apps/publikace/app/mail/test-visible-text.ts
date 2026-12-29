/**
 * What an e-mail reads as, for a test that compares it word for word: its entities as text,
 * a space where a block or a line ends, and `~` for a no-break space. A tag inside a line leaves
 * nothing, so a space lost or added beside it shows.
 */
export function visibleText(html: string): string {
  return html
    .replaceAll(/<\/?(?:strong|span|a)\b[^>]*>/g, '')
    .replaceAll(/<[^>]+>/g, ' ')
    .replaceAll(/&nbsp;|\u00a0/g, '~')
    .replaceAll(/\s+/g, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .trim()
}

/** The words a control or a link adds to its label for a screen reader alone. */
const SCREEN_READER_TEXT = /<span class="vdm-sr-only">.*?<\/span>/gs

/** A break `EmailAddress` puts in an address, with the start of the span it opens before the `@`. */
const ADDRESS_BREAK = /<wbr\s*\/?>(?:<span[^>]*>(?=@))?/g

/**
 * The words of a page or an e-mail for a test to search, those of a screen reader included. A tag
 * stands as a space, so words of two elements are never glued together, and the space it leaves
 * before punctuation or inside quotation marks and brackets is dropped. Non-breaking spaces read
 * as plain ones.
 *
 * @param html The markup, whole or a part of it.
 * @returns Its text on one line.
 */
export function textOf(html: string): string {
  return html
    .replace(ADDRESS_BREAK, '')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;?“)])/g, '$1')
    .replace(/([„(]) /g, '$1')
}

/**
 * `textOf` without the words a label adds for a screen reader alone, such as the note on a link that
 * it opens in a new tab. A status line hidden the same way, with a `role`, stays in.
 *
 * @param html The markup, whole or a part of it.
 * @returns Its text on one line, without those words.
 */
export function visibleTextOf(html: string): string {
  return textOf(html.replace(SCREEN_READER_TEXT, ''))
}

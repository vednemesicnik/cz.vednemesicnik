/*
 * A text of several lines as an app keeps it, and its length as the server counts it, so a counter
 * in the browser and the server's check never disagree.
 */

/** The text without the space around it, its line ends one character whatever the browser sent. */
export function keptText(text: string): string {
  return text.normalize('NFC').replaceAll('\r\n', '\n').trim()
}

/** How many characters the app would keep of a text; an emoji is one, as is a line end. */
export function keptLength(text: string): number {
  return [...keptText(text)].length
}

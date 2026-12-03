/** What every e-mail of Účty shares: the sender's name, escaping, the document around a body. */

/** The display name of `oznameni@` in Účty's e-mails (`11a`). */
export const SENDER_NAME = 'Účty spolku Vedneměsíčník'

/** Escapes text for HTML, so what a person typed stays text. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/*
 * No text or background colour anywhere: what an e-mail does not set, a mail client in dark mode
 * does not have to invert. A mail client loads no web font, so the stack is the magazine's
 * e-mails' own.
 */
export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'

/** The document around a body, with the subject as its title. */
export function htmlDocument(subject: string, body: string): string {
  return `<!doctype html><html lang="cs"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head><body style="margin:0;padding:24px;font-family:'Helvetica Neue',Arial,sans-serif">${body}</body></html>`
}

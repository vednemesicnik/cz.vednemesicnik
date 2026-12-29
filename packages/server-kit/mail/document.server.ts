/** What every e-mail of the apps shares: escaping, the logo and the document around a body. */

/** Escapes text for HTML, so what a person typed stays text. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * The magazine's logo at the top of every e-mail, as the magazine's own e-mails carry it: one
 * address on the magazine's website, so the logo changes everywhere at once. It is a PNG with a
 * transparent ground, so it sets no area a client in dark mode would have to invert.
 */
export const EMAIL_LOGO_URL = 'https://vednemesicnik.cz/images/email-logo.png'

const LOGO = `<img src="${EMAIL_LOGO_URL}" width="36" height="36" alt="Vedneměsíčník" style="display:block;width:36px;height:36px;border:0;margin:0 0 18px">`

/**
 * The stack every e-mail of the magazine uses: a mail client loads no web font. A table's cell
 * repeats it, because some clients do not hand the body's font down into a table.
 */
export const EMAIL_FONT_FAMILY = "'Helvetica Neue',Arial,sans-serif"

/** The document around a body, with the subject as its title and the logo above it. */
export function htmlDocument(subject: string, body: string): string {
  return `<!doctype html><html lang="cs"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head><body style="margin:0;padding:24px;font-family:${EMAIL_FONT_FAMILY}">${LOGO}${body}</body></html>`
}

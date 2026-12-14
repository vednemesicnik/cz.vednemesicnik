import { escapeHtml } from './document.server.ts'

/*
 * What the bodies of the apps' e-mails are put together from. Text sets no colour, so a mail
 * client in dark mode has nothing to invert; only a filled area sets a ground, and always its
 * text's colour with it, so the pair stays readable in either mode.
 */

export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'

const BUTTON_STYLE =
  'display:inline-block;margin:0 0 24px;padding:12px 20px;border-radius:8px;background:#7c3aed;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none'

/** A link drawn as the design's button, in the violet of the magazine's e-mails. */
export function emailButton(href: string, label: string): string {
  return `<p style="margin:0"><a href="${escapeHtml(href)}" style="${BUTTON_STYLE}">${escapeHtml(label)}</a></p>`
}

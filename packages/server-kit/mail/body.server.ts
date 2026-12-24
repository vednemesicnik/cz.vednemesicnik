import { escapeHtml } from './document.server.ts'

/*
 * What the bodies of the apps' e-mails are put together from. Text sets no colour, so a mail
 * client in dark mode has nothing to invert; only a filled area sets a ground, and always its
 * text's colour with it, so the pair stays readable in either mode.
 */

export const PARAGRAPH_STYLE = 'margin:0 0 16px;font-size:15px;line-height:1.6'

/* 44 px high with either variant's own padding, the size a thumb needs. */
const BUTTON_STYLE =
  'display:inline-block;margin:0 0 24px;border-radius:8px;font-size:15px;line-height:20px;font-weight:600;text-decoration:none'

/* The outline's padding leaves room for its border. */
const BUTTON_VARIANTS = {
  outline: 'padding:11px 19px;border:1px solid #cad5e2;color:inherit',
  primary: 'padding:12px 20px;background:#7c3aed;color:#ffffff',
}

/**
 * A link drawn as the design's button: `primary` in the violet of the magazine's e-mails, `outline`
 * for the answer beside it.
 */
export function emailButton(
  href: string,
  label: string,
  variant: keyof typeof BUTTON_VARIANTS = 'primary',
): string {
  return `<p style="margin:0"><a href="${escapeHtml(href)}" style="${BUTTON_STYLE};${BUTTON_VARIANTS[variant]}">${escapeHtml(label)}</a></p>`
}

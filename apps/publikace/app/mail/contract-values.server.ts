import { escapeHtml } from './association.server.ts'

/*
 * The values a contract in an e-mail identifies its subject by (`20f`, `21c`). They stand whole, so
 * they break anywhere: a hash is wider than a phone.
 */

const CODE_STYLE =
  'font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;word-break:break-all'

/** A SHA-256 as the contract names it. */
export function hashValue(hash: string): string {
  return `<span style="${CODE_STYLE}">${escapeHtml(hash)}</span>`
}

/** The stored name of an artwork's file, which opens its record. */
export function storedNameValue(storedName: string): string {
  return `<strong style="${CODE_STYLE}">${escapeHtml(storedName)}</strong>`
}

/** Where an artwork comes from: words or an address of any length. */
export function sourceValue(source: string): string {
  return `<span style="word-break:break-all">${escapeHtml(source)}</span>`
}

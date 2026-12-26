import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Link } from '../../data/links.server.ts'

/* The sentences of the links (`15a`–`15d`, `11a`), as the copywriter settled them (thread
   qmguc3yh). */

/** The longest label, description and address a link takes, which its fields hold to as well. */
export const LABEL_MAX_LENGTH = 80
export const DESCRIPTION_MAX_LENGTH = 160
export const URL_MAX_LENGTH = 2000

export const LINKS_TITLE = 'Odkazy'
export const EVERYONE_NAME = 'Pro všechny'

export const LABEL_MISSING = 'Napište popisek.'
export const LABEL_TOO_LONG = `Zkraťte popisek na nejvýš ${LABEL_MAX_LENGTH} znaků.`
export const URL_NOT_HTTPS = tied`Zadejte adresu, která začíná na https:// a obsahuje doménu.`
/** Shortening an address would break it, so the sentence asks for another one. */
export const URL_TOO_LONG = 'Použijte kratší adresu, nejvýš 2 000 znaků.'
export const DESCRIPTION_TOO_LONG = `Zkraťte popis na nejvýš ${DESCRIPTION_MAX_LENGTH} znaků.`
/** The section chosen is not one the person may keep, or no longer is. */
export const SECTION_MISSING = 'Vyberte jinou sekci.'

/** `15b`: what a link to Drive does not do. */
export const URL_HINT = tied`Jen https://. Odkaz na Disk Google nikomu nic nesdílí: přístup se nastavuje na Disku.`

/** `15a`: a section with no link, to who may add one. */
export const NO_LINK_YET = 'Zatím tu žádný odkaz není.'

/** Where a link leads, under its label (`11a`, `15a`): Drive by its name, anything else by its host. */
export function destinationOf(url: string): string {
  if (!URL.canParse(url)) return url
  let host = new URL(url).hostname.replace(/^www\./, '')
  return host === 'drive.google.com' || host === 'docs.google.com' ? 'Disk Google' : host
}

/**
 * The line under a link's label in the order mode (`15c`): where it leads, after its description
 * when another of `links` would read the same without it.
 */
export function orderedDetail(link: Link, links: readonly Link[]): string {
  let destination = destinationOf(link.url)
  let hasTwin = links.some(
    ({ id, label, url }) =>
      id !== link.id && label === link.label && destinationOf(url) === destination,
  )
  return hasTwin && link.description !== null ? `${link.description} · ${destination}` : destination
}

export function addedMessage(label: string): string {
  return `Přidán odkaz ${label}.`
}

export function savedMessage(label: string): string {
  return `Odkaz ${label} je uložený.`
}

export function removedMessage(label: string): string {
  return `Odkaz ${label} je odebraný.`
}

export function restoredMessage(label: string): string {
  return `Odkaz ${label} je zpátky.`
}

/**
 * A change refused because the link, the order or the person's right to them changed first, which
 * the app does not tell apart: the page shows them as they are now.
 */
export const CHANGED_MESSAGE = 'Změna se neuložila. Na stránce vidíte aktuální stav.'

/** _Vrátit_ after the night swept the removed link, or after its section went. */
export const NOT_RESTORED_MESSAGE = 'Odkaz už vrátit nejde.'

/** How many links a section holds, in Settings (`20a`). */
export function linkCount(count: number): string {
  if (count === 1) return '1 odkaz'
  if (count >= 2 && count <= 4) return `${count} odkazy`
  return `${count} odkazů`
}

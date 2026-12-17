import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The sentences of the links (`15a`–`15d`, `11a`). Working copy until the copywriter has been
   through them. */

/** The longest label, description and address a link takes, which its fields hold to as well. */
export const LABEL_MAX_LENGTH = 80
export const DESCRIPTION_MAX_LENGTH = 160
export const URL_MAX_LENGTH = 2000

export const LINKS_TITLE = 'Odkazy'
export const EVERYONE_NAME = 'Pro všechny'

export const LABEL_MISSING = 'Napište popisek.'
export const LABEL_TOO_LONG = `Zkraťte popisek na nejvýš ${LABEL_MAX_LENGTH} znaků.`
export const URL_NOT_HTTPS = 'Zadejte adresu, která začíná https://.'
export const URL_TOO_LONG = 'Zkraťte adresu na nejvýš 2 000 znaků.'
export const DESCRIPTION_TOO_LONG = `Zkraťte popis na nejvýš ${DESCRIPTION_MAX_LENGTH} znaků.`
export const SECTION_MISSING = 'Vyberte sekci.'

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

export function moveUpLabel(label: string): string {
  return `Výš: ${label}`
}

export function moveDownLabel(label: string): string {
  return `Níž: ${label}`
}

/** The heading of a section being ordered (`15c`). */
export function orderingTitle(sectionName: string): string {
  return `${sectionName} · řazení`
}

export function addedMessage(label: string): string {
  return `Odkaz ${label} je přidaný.`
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

/** A change refused because somebody else changed the link or the order first. */
export const CHANGED_MESSAGE = 'Mezitím odkazy změnil někdo jiný. Tady jsou, jak teď vypadají.'

/** _Vrátit_ after the night swept the removed link, or after its section went. */
export const NOT_RESTORED_MESSAGE = 'Odkaz už vrátit nejde.'

/** How many links a section holds, in Settings (`20a`). */
export function linkCount(count: number): string {
  if (count === 1) return '1 odkaz'
  if (count >= 2 && count <= 4) return `${count} odkazy`
  return `${count} odkazů`
}

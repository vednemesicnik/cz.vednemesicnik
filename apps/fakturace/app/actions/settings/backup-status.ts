import { formatInstant } from '../../domain/dates.ts'
import { formatFileSize } from '../../ui/file-size.ts'

/**
 * When the database was last copied to Drive — and, just as importantly, when it was not.
 *
 * The backup runs unattended, so **silence is its dangerous failure mode**: one that has
 * been failing for three weeks is otherwise discovered on the day it is needed. This is
 * the app saying it out loud, and it is the reason `9a` keeps the backup in Nastavení at
 * all — somebody who came to change an address still passes its tag on the rozcestník.
 *
 * Three states, and the third is not the second. *Nepodařilo se zjistit* means the service
 * could not be asked — which says nothing about whether a backup exists — while *zatím
 * žádná* is a settled answer from a service that answered. Collapsing them would let an
 * outage read as an empty archive, or worse, the other way round.
 */
export type BackupStatus =
  | { kind: 'none' }
  | { kind: 'unknown'; message: string }
  | { hours: number | null; kind: 'latest'; name: string; on: string; sizeBytes: number }

/** Past this, the readout stops being a fact and starts being a warning. */
const STALE_AFTER_HOURS = 48

/**
 * Whether the readout is bad news, which is the one thing both the section and the
 * rozcestník have to agree on.
 *
 * A future timestamp is somebody's clock being wrong rather than a fresh backup — but it is
 * also not evidence of a missing one, so it reads as fresh rather than as an alarm.
 */
export function backupIsAlarming(status: BackupStatus): boolean {
  if (status.kind !== 'latest') return true
  return status.hours !== null && status.hours >= STALE_AFTER_HOURS
}

/** The sentence on `/settings/backup`, where there is room to say what and when. */
export function backupSentence(status: BackupStatus): string {
  if (status.kind === 'unknown') {
    return `Stav zálohy se nepodařilo zjistit. ${status.message}`
  }

  if (status.kind === 'none') {
    return 'Zatím nebyla pořízena žádná záloha databáze.'
  }

  let when = formatInstant(status.on) ?? status.name
  let text = `Poslední záloha: ${when} · ${formatFileSize(status.sizeBytes)}`

  if (backupIsAlarming(status)) {
    return `${text}. Starší než dva dny — zálohování možná neběží.`
  }

  return text
}

/**
 * The same fact in the width of a tag.
 *
 * It says whether the backup is running, never when — a rozcestník row is a reason to open
 * the section or to walk past it, and a date is only useful to somebody who has already
 * decided to look.
 */
export function backupTag(status: BackupStatus): string {
  if (status.kind === 'unknown') return 'Stav zálohy neznámý'
  if (status.kind === 'none') return 'Zatím žádná záloha'
  if (backupIsAlarming(status)) return 'Záloha neběží'
  return 'Záloha v pořádku'
}

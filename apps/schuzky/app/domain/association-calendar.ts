import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { SharedCalendar } from '../calendar/shared-calendars.server.ts'

/*
 * _Kalendář spolku_ in Settings: which calendars can be picked (`16i`), what is wrong with the
 * picked one (`16j`), and the words of both and of the part itself (`16h`).
 */

/** What Google Calendar calls the right to change events, in its own Czech. */
const WRITING_RIGHT = '„Provádět změny a zobrazit všechny podrobnosti událostí“'

/** A calendar the dialog offers. */
export type CalendarOption = {
  description: string | null
  hasMeet: boolean
  id: string
  name: string
  /** Another calendar in the dialog has the same name, so only the id tells them apart. */
  needsId: boolean
}

/** The picked calendar, as the app keeps it. */
type Picked = { id: string; name: string }

/** The calendars to pick from: those the app may write into, without the one picked already. */
export function calendarOptions(
  calendars: readonly SharedCalendar[],
  picked: Picked | null,
): CalendarOption[] {
  let offered = calendars.filter(({ canWrite, id }) => canWrite && id !== picked?.id)
  let names = [...offered.map(({ name }) => name), ...(picked === null ? [] : [picked.name])]
  return offered.map(({ description, hasMeet, id, name }) => ({
    description,
    hasMeet,
    id,
    name,
    needsId: names.filter((other) => other === name).length > 1,
  }))
}

/** The id of the picked calendar when one on offer has its name, so that the two can be told apart. */
export function pickedIdShown(options: readonly CalendarOption[], picked: Picked): string | null {
  return options.some(({ name }) => name === picked.name) ? picked.id : null
}

/** Whether the app may write into the calendar `id`; not into one it does not see. */
export function isWritable(calendars: readonly SharedCalendar[], id: string): boolean {
  return calendars.some((calendar) => calendar.id === id && calendar.canWrite)
}

export type CalendarNotice = { text: string; tone: 'error' | 'warning' }

/**
 * What to mend about the picked calendar, or `null` when everything works. One thing at a time:
 * without the right to write nothing works, so Google Meet waits its turn.
 */
export function calendarNotice(
  calendars: readonly SharedCalendar[],
  picked: Picked,
  accountEmail: string,
): CalendarNotice | null {
  let calendar = calendars.find(({ id }) => id === picked.id)
  if (calendar === undefined) {
    return {
      text: tied`Obnovte sdílení kalendáře „${picked.name}“ s účtem ${accountEmail} nebo vyberte jiný kalendář. Aplikace tento kalendář nevidí. Někdo ho přestal sdílet s účtem aplikace nebo ho smazal.`,
      tone: 'error',
    }
  }
  if (!calendar.canWrite) {
    return {
      text: tied`Ve sdílení kalendáře „${calendar.name}“ nastavte účtu aplikace oprávnění ${WRITING_RIGHT}. Bez něj aplikace nemůže do kalendáře zapisovat.`,
      tone: 'error',
    }
  }
  if (!calendar.hasMeet) {
    return {
      text: tied`Povolte pro tento kalendář Google Meet nebo vyberte jiný kalendář. Termín schůzky s odkazem na Meet teď nejde potvrdit. Bez odkazu ano. Jakmile v Googlu povolíte Google Meet, načtěte tuto stránku znovu, aby organizátoři mohli přidat odkaz.`,
      tone: 'warning',
    }
  }
  return null
}

/** Under the part's title: which calendar to pick, the own one of the app's mailbox, and why. */
export function calendarLead(mailboxEmail: string): string {
  return tied`Do vybraného kalendáře aplikace zapisuje potvrzené schůzky. Vyberte kalendář účtu ${mailboxEmail}. Jinak bude Google posílat pozvánky z jiné adresy.`
}

export const NO_CALENDAR = tied`Zatím žádný. Bez něj nejde potvrdit termín schůzky.`

/** After `NO_CALENDAR` while the app's account is not connected: no calendar could be listed. */
export function pickNeedsAccountText(accountEmail: string): string {
  return tied`Vybrat ho půjde, až bude připojený účet ${shortAccount(accountEmail)}.`
}

export const CALENDAR_SAVED = 'Kalendář spolku je uložený.'

export const PICK_CALENDAR_TEXT = {
  missing: tied`Vyberte kalendář.`,
  noMeet: tied`Bez Google Meet. Termín schůzky s odkazem na Meet nepůjde potvrdit.`,
  noOther: tied`Žádný další kalendář, do kterého smí aplikace zapisovat, tu není.`,
  none: tied`Zatím tu žádný není.`,
  pending: 'Ukládá se…',
  reload: tied`Načíst znovu`,
  silentOnLoad: tied`Zkuste kalendáře načíst za chvíli znovu. Google teď neodpovídá.`,
  silentOnSave: tied`Zkuste kalendář uložit za chvíli znovu. Google teď neodpovídá.`,
} as const

/** Above the buttons: what picking does, and what it leaves where it is. */
export function consequenceText(change: 'change' | 'change-from-lost' | 'first'): string {
  switch (change) {
    case 'first':
      return tied`Do vybraného kalendáře bude aplikace zapisovat potvrzené schůzky.`
    case 'change':
      return tied`Do nového kalendáře aplikace zapíše jen schůzky potvrzené po uložení změny. Dřív potvrzené schůzky zůstanou v dosavadním kalendáři. Tam je aplikace dál mění a ruší, dokud do něj smí zapisovat.`
    case 'change-from-lost':
      return tied`Do nového kalendáře aplikace zapíše jen schůzky potvrzené po uložení změny. Dřív potvrzené schůzky nepřesune. Dokud do dosavadního kalendáře nemůže zapisovat, nemůže je ani měnit nebo rušit.`
  }
}

/**
 * How a calendar gets into the dialog. One nobody shared and one whose sharing the account has not
 * accepted look the same to the app, so both steps are named.
 */
export function shareCalendarText(accountEmail: string): string {
  return tied`Ověřte s tím, kdo spravuje Google Workspace, že kalendář sdílí s účtem ${accountEmail} s oprávněním ${WRITING_RIGHT}. Zkontrolujte také, že tento účet přijal sdílení přes odkaz v e-mailu od Googlu.`
}

/**
 * The picked calendar stopped being writable while the dialog was open. Where no other is left to
 * pick, `shareCalendarText` under it says what to do.
 */
export function notWritableText(name: string, hasOther: boolean): string {
  let reason = tied`Do kalendáře „${name}“ už aplikace nesmí zapisovat.`
  return hasOther ? `${tied`Vyberte jiný kalendář.`} ${reason}` : reason
}

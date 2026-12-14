import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { SharedCalendar } from '../calendar/shared-calendars.server.ts'

/*
 * _Kalendář spolku_ in Settings: which calendars can be picked (`16i`), what is wrong with the
 * picked one (`16j`), and the words of both and of the part itself (`16h`).
 */

/** What Google Calendar calls the right to change events, in its own Czech. */
const WRITING_RIGHT = '„Provádět změny událostí“'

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
      text: tied`Obnovte sdílení kalendáře „${picked.name}“ s účtem ${accountEmail}, nebo vyberte jiný. Aplikace ho teď nevidí: někdo zrušil sdílení, nebo kalendář smazal.`,
      tone: 'error',
    }
  }
  if (!calendar.canWrite) {
    return {
      text: tied`Ve sdílení kalendáře ${calendar.name} nastavte účtu aplikace oprávnění ${WRITING_RIGHT}. Bez něj aplikace nemůže do kalendáře zapisovat.`,
      tone: 'error',
    }
  }
  if (!calendar.hasMeet) {
    return {
      text: tied`Povolte v kalendáři Google Meet, nebo vyberte jiný. Termín s odkazem na Meet teď nejde potvrdit, bez odkazu ano.`,
      tone: 'warning',
    }
  }
  return null
}

export const CALENDAR_LEAD = tied`Sem aplikace zapisuje potvrzené schůzky. Kalendář zakládá a s celou doménou sdílí ten, kdo spravuje Google Workspace.`

export const NO_CALENDAR = tied`Zatím žádný. Bez něj nejde potvrdit termín schůzky.`

/** After `NO_CALENDAR` while the app's account is not connected: no calendar could be listed. */
export function pickNeedsAccountText(accountEmail: string): string {
  return tied`Vybrat ho půjde, až bude připojený účet ${shortAccount(accountEmail)}.`
}

export const CALENDAR_SAVED = 'Kalendář spolku je uložený.'

export const PICK_CALENDAR_TEXT = {
  missing: tied`Vyberte kalendář.`,
  noMeet: tied`Bez Google Meet: schůzku s odkazem na Meet do něj nepůjde potvrdit.`,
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
      return tied`Aplikace do něj bude zapisovat potvrzené schůzky.`
    case 'change':
      return tied`Do vybraného kalendáře půjdou jen schůzky potvrzené od teď. Dřív potvrzené zůstanou v dosavadním a aplikace je mění a ruší tam.`
    case 'change-from-lost':
      return tied`Do vybraného kalendáře půjdou jen schůzky potvrzené od teď. Dřív potvrzené zůstanou v dosavadním. Dokud do něj aplikace nesmí zapisovat, nejde je změnit ani zrušit.`
  }
}

/**
 * How a calendar gets into the dialog. One nobody shared and one whose sharing the account has not
 * accepted look the same to the app, so both steps are named.
 */
export function shareCalendarText(accountEmail: string): string {
  return tied`Požádejte člověka, který spravuje Google Workspace, aby kalendář sdílel s účtem ${accountEmail} s oprávněním ${WRITING_RIGHT}. Účet pak musí sdílení přijmout odkazem v e-mailu.`
}

/** The picked calendar stopped being writable while the dialog was open. */
export function notWritableText(name: string): string {
  return tied`Vyberte jiný kalendář. Do kalendáře „${name}“ už aplikace nesmí zapisovat.`
}

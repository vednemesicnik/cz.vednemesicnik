import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { CALENDAR_SILENT } from '../../domain/public/estimate-words.ts'

/** What the meeting's page says about the calendars' estimates (`13a`, `13j`). */
export const ESTIMATE_TEXT = {
  explained: tied`Dokud člověk neodešle hlas, vidíte u budoucích termínů odhad z jeho kalendáře: volno, obsazeno nebo nevíme. U hostů a lidí, kteří kalendář nesdílejí, stojí „nevíme“.`,
  /** After `explained`, when somebody's _nevíme_ stands for a calendar that did not answer (`13j`). */
  silent: CALENDAR_SILENT,
  fill: tied`Vyplnit podle kalendáře`,
}

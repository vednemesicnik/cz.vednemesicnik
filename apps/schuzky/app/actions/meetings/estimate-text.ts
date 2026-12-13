import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** What the meeting's page says about the calendars' estimates (`13a`, `13j`). */
export const ESTIMATE_TEXT = {
  explained: tied`Dokud člověk neodešle hlas, uvidíte u termínů odhad z jeho kalendáře: volno, obsazeno, nebo nevíme u hostů a kalendářů, které nesdílejí.`,
  /** After `explained`, while a calendar somebody's _nevíme_ stands for does not answer (`13j`). */
  silent: tied`Kalendář Google teď neodpovídá, a tak může stát „nevíme“ i u lidí, kteří kalendář sdílejí.`,
  fill: tied`Vyplnit podle kalendáře`,
}

import { tied } from '@vednemesicnik/ui/public/typography.ts'

/*
 * When a guest's data is deleted. The meeting and its votes go 12 months after it took place or
 * was cancelled; the guest's name only with the last meeting they are invited to, so no line
 * promises it any sooner (`security.md` § Personal data).
 */

const NAME_LINE =
  'Pokud jste mezi pozvanými i na další schůzce, vaše jméno smažeme až s poslední z nich. Jinak ho smažeme spolu s touto schůzkou.'

/** For a meeting that is still to take place. */
export const RETENTION_LINE = tied`Rok po schůzce smažeme schůzku i všechny hlasy. ${NAME_LINE}`

/** For a cancelled one (`14u`). */
export const CANCELLED_RETENTION_LINE = tied`Rok po zrušení smažeme schůzku i všechny hlasy. ${NAME_LINE}`

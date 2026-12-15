import { tied } from '@vednemesicnik/ui/public/typography.ts'

/*
 * When a guest's data is deleted. The meeting and its votes go 12 months after it took place or
 * was cancelled; the guest's name and address only with the last meeting they are invited to, so
 * no line promises it any sooner (`security.md` § Personal data).
 */

/** For a meeting in any state: one that nobody confirms is cancelled without an e-mail. */
export const RETENTION_LINES: readonly string[] = [
  tied`Schůzku i všechny hlasy smažeme rok po jejím skončení nebo zrušení. Vaše jméno a e-mail smažeme spolu s poslední schůzkou, na které jste mezi pozvanými.`,
]

/** For a meeting the e-mail says is cancelled (`14u`). */
export const CANCELLED_RETENTION_LINES: readonly string[] = [
  tied`Rok po zrušení smažeme schůzku i všechny hlasy. Pokud jste mezi pozvanými i na další schůzce, vaše jméno smažeme až s poslední z nich. Jinak ho smažeme spolu s touto schůzkou.`,
]

/**
 * For a vote from the open link's form (`17f`): what happens without a confirmation stands first
 * and alone, for a reader who filled nothing in.
 */
export const UNCONFIRMED_VOTE_RETENTION_LINES: readonly string[] = [
  tied`Bez potvrzení smažeme jméno, e-mail i hlas z formuláře nejdřív týden po jeho odeslání. Zpravidla je smažeme v noci, až hlasování skončí a už ho nepůjde prodloužit.`,
  tied`Po potvrzení smažeme schůzku i hlas rok po jejím skončení nebo zrušení. Jméno a e-mail z aplikace smažeme spolu s poslední schůzkou, na které jste mezi pozvanými.`,
]

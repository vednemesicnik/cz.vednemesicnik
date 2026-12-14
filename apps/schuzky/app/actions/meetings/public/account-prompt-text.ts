import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The nudge to ask for an account (`13b`; copy thread `j4vr4its`). The state of the request
   (`13d`) is the sentence Účty itself says of it, word for word. */
export const ACCOUNT_PROMPT_TEXT = {
  ask: tied`Požádat o účet`,
  dismiss: tied`Teď ne`,
  nudge: tied`Schůzky, na které vás pozvou na tuto adresu, uvidíte v jednom přehledu.`,
  nudgeLead: tied`Členové spolku a šéfredaktoři mohou požádat o účet @vednemesicnik.cz.`,
}

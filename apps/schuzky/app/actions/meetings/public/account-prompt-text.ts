import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The nudge to ask for an account (`13b`; copy thread `j4vr4its`). The state of the request
   (`13d`) is the sentence Účty itself says of it, word for word. */
export const ACCOUNT_PROMPT_TEXT = {
  ask: tied`Požádat o účet`,
  dismiss: tied`Teď ne`,
  nudge: tied`Pokud sdílíte kalendář, u každého termínu uvidíte, jestli máte volno.`,
  nudgeLead: tied`S účtem @vednemesicnik.cz otevřete schůzku i bez hledání e-mailu.`,
}

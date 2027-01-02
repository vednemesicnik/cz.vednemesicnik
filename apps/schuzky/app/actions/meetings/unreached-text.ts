import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Unreached } from '../../data/unreached-guests.server.ts'

/** What an e-mail that did not reach somebody was about: changed dates (`14o`), or how the meeting stands. */
export type UnreachedAbout = Unreached['about'] | 'dates-changed'

/** The callout's first sentence (`14al`, `14o`, `14t`): what to tell these people. */
export const UNREACHED_TEXT: Readonly<Record<UnreachedAbout, string>> = {
  cancellation: tied`Dejte těmto lidem vědět, že se schůzka nekoná. Odeslání e-mailu se nepodařilo potvrdit.`,
  'date-dropped': tied`Dejte těmto lidem vědět, že původní termín už neplatí. Odeslání e-mailu se nepodařilo potvrdit.`,
  'dates-changed': tied`Dejte těmto lidem vědět o změně termínů. Odeslání e-mailu se nepodařilo potvrdit.`,
  'place-dropped': tied`Dejte těmto lidem vědět, kdy se schůzka koná a že původní místo už neplatí. Odeslání e-mailu se nepodařilo potvrdit.`,
  when: tied`Dejte těmto lidem vědět, kdy se schůzka koná. Odeslání e-mailu se nepodařilo potvrdit.`,
  'when-and-where': tied`Dejte těmto lidem vědět, kdy a kde se schůzka koná. Odeslání e-mailu se nepodařilo potvrdit.`,
}

/** Under the addresses after changed dates, the only ones shown once. */
export const UNREACHED_ONCE = tied`Adresy si zkopírujte teď. Až stránku otevřete znovu, už tu nebudou.`

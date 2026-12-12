import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** Which e-mail did not reach somebody: the one about changed dates (`14o`) or `14t`'s. */
export type UnreachedAbout = 'cancellation' | 'dates-changed'

/*
 * The callout on the meeting's page with the addresses an e-mail did not reach: what to tell them
 * first, by the e-mail it was, and that the addresses are here only now.
 */
export const UNREACHED_TEXT: Readonly<Record<UnreachedAbout | 'once', string>> = {
  cancellation: tied`Dejte těmto lidem vědět, že se schůzka nekoná. Odeslání e-mailu se nepodařilo potvrdit.`,
  'dates-changed': tied`Dejte těmto lidem vědět o změně termínů. Odeslání e-mailu se nepodařilo potvrdit.`,
  once: tied`Adresy si zkopírujte teď. Až stránku otevřete znovu, už tu nebudou.`,
}

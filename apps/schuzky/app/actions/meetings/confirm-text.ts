import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* `14k`'s sentences around a confirmation. */
export const CONFIRM_MESSAGES = {
  allBegun: tied`Všechny navržené termíny už začaly. Žádný už nelze potvrdit.`,
  already: tied`Schůzka je už potvrzená. Zkontrolujte termín pod názvem schůzky.`,
  begun: tied`Vyberte jiný termín. Vybraný termín už začal.`,
  confirmed: tied`Termín je potvrzený.`,
  inFlight: tied`Počkejte prosím na odpověď Kalendáře Google. Potvrzení už probíhá. Pokud se termín do minuty nepotvrdí, zkuste to znovu.`,
  /** After Google refused the Meet link; `14ae`'s warning with what did not happen. */
  noMeet: tied`Potvrďte termín bez odkazu na Google Meet nebo se nejdřív obraťte na správce Schůzek. S odkazem na Meet teď termín nejde potvrdit. Událost nevznikla a žádná pozvánka neodešla. Po potvrzení už odkaz v Schůzkách nepřidáte.`,
  lost: tied`Zkuste termín potvrdit znovu za minutu. Zatím není jasné, jestli událost vznikla a pozvánky odešly. Pokud událost vznikla, platí původní termín, i když vyberete jiný. Druhá událost nevznikne.`,
  notOpen: tied`Termín už nelze potvrdit.`,
  removed: tied`Vyberte jiný termín. Vybraný termín byl mezitím odebrán.`,
  refused: tied`Zkuste termín potvrdit znovu. Událost nevznikla a žádná pozvánka neodešla.`,
  unavailable: tied`Obraťte se na správce Schůzek. Do kalendáře spolku teď nelze zapisovat.`,
}

/** `14c`'s button, the Meet box and what `14ae` says when the picked calendar has no Meet. */
export const CONFIRM_TEXT = {
  action: tied`Potvrdit a pozvat`,
  actionWithoutMeet: tied`Potvrdit bez Meetu`,
  meet: tied`Přidat odkaz na Google Meet`,
  meetNotAllowed: tied`Pro tento kalendář teď nejde přidat odkaz na Meet.`,
  meetWanted: tied`Potvrďte termín bez odkazu na Google Meet nebo se nejdřív obraťte na správce Schůzek. S odkazem na Meet teď termín nejde potvrdit. Po potvrzení už odkaz v Schůzkách nepřidáte.`,
  pending: tied`Termín se potvrzuje…`,
} as const

/** `14af`: no calendar is picked in Settings. */
export const NO_CALENDAR_TEXT = {
  reason: tied`Obraťte se na správce Schůzek. Aby šlo potvrdit termín, musí správce v Nastavení vybrat kalendář spolku.`,
  title: tied`Termín zatím nejde potvrdit`,
} as const

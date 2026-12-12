import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* `14k`'s sentences around a confirmation (copy thread `qid6ne56`). */
export const CONFIRM_MESSAGES = {
  allBegun: tied`Všechny navržené termíny už začaly. Žádný už nelze potvrdit.`,
  already: tied`Schůzka je už potvrzená. Zkontrolujte termín pod názvem schůzky.`,
  begun: tied`Vyberte jiný termín. Vybraný termín už začal.`,
  confirmed: tied`Termín je potvrzený.`,
  inFlight: tied`Počkejte prosím na odpověď Kalendáře Google. Potvrzení už probíhá. Pokud se termín do minuty nepotvrdí, zkuste to znovu.`,
  lost: tied`Zkuste termín potvrdit znovu za minutu. Zatím není jasné, jestli událost vznikla a pozvánky odešly. Pokud událost vznikla, platí původní termín, i když vyberete jiný. Druhá událost nevznikne.`,
  notOpen: tied`Termín už nelze potvrdit.`,
  removed: tied`Vyberte jiný termín. Vybraný termín byl mezitím odebrán.`,
  refused: tied`Zkuste termín potvrdit znovu. Událost nevznikla a žádná pozvánka neodešla.`,
  unavailable: tied`Obraťte se na správce Schůzek. Do kalendáře spolku teď nelze zapisovat.`,
}

import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The open link's form (`17c`) and its card (`17e`): the canvas's words (copy `uc6129by`). */
export const VISITOR_MESSAGES = {
  emailInvalid: tied`Zadejte e-mail ve tvaru jan.novak@external.test.`,
  emailMissing: tied`Vyplňte e-mail.`,
  emailNoAt: tied`Doplňte do e-mailové adresy zavináč.`,
  /* The 100 e-mails a day of one meeting, which the canvas does not draw (copy u3z3vfo5). */
  meetingLimit: tied`Zkuste si odkaz poslat zítra. Pro tuto schůzku už dnes další odkaz k potvrzení poslat nejde.`,
  nameMissing: tied`Vyplňte jméno.`,
  resent: tied`Odkaz byl odeslán znovu. Předchozí už neplatí.`,
}

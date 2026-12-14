import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { noticeMessage, prose, smallProse } from './notice-parts.server.ts'
import type { VoteConfirmation } from './send-notice.server.ts'

/**
 * The link that confirms a vote from the open link's form (`17f`). Anybody could have typed the
 * address, so it says how the reader came to get it and what to do when it was not them.
 */
export function voteConfirmationEmail(notice: VoteConfirmation): MailMessage {
  let { meeting, organiser } = notice
  return noticeMessage(notice, {
    button: 'Potvrdit hlas',
    middle: [
      prose`tuto adresu někdo zadal při hlasování o termínu schůzky ${meeting}, kterou organizuje ${organiser.name}.`,
      prose`Pokud jste formulář vyplnili vy, potvrďte svůj hlas. Pokud už jste hlas odeslali dřív, potvrzením ho nahradíte.`,
    ],
    reason: tied`Tento e-mail byl odeslán, protože někdo zadal tuto adresu na stránce schůzky „${meeting.title}“.`,
    retention: tied`Po potvrzení smažeme jméno, e-mail i hlas rok po schůzce, bez potvrzení smažeme hlas, jakmile odkaz z tohoto e-mailu přestane platit.`,
    subject: `Potvrďte hlas · ${meeting.title}`,
    under: [
      smallProse`Tento odkaz je jen pro vás a pro tuto schůzku. Nepřeposílejte ho.`,
      smallProse`Pokud jste formulář nevyplnili, e-mail smažte. Bez potvrzení se hlas z formuláře nezaznamená.`,
    ],
  })
}

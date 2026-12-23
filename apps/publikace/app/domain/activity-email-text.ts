/**
 * The words of the five e-mails of the activity question (`22g`–`22k`). They share the page's
 * (`activity-text.ts`), and like it never say _v redakci_ of the person asked.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { waitingReason, WAITING_TITLE, WEB_FOLLOWS } from './activity-text.ts'
import { formatPlainDate } from './time.ts'

/** An e-mail of the activity question to send, with the dates it tells. */
export type ActivityEmail = {
  /** Whether the person has a role, and so the web shows them. */
  hasRoles: boolean
  /** The row's ID, the same on every attempt: the mail service's idempotency key. */
  noticeId: string
  personName: string
  roundId: string
  to: string
} & (
  | { step: 'question' }
  /** `isFirst` also for the second one where an outage left the first out. */
  | { askedOn: Temporal.PlainDate; isFirst: boolean; step: 'first-reminder' | 'second-reminder' }
  /** `dropsFrom` is the first day the person would be outside the newsroom. */
  | { askedOn: Temporal.PlainDate; dropsFrom: Temporal.PlainDate; step: 'final-warning' }
  /** `returnsUntil` is the last day the link holds when the e-mail is confirmed the same day. */
  | { outsideSince: Temporal.PlainDate; returnsUntil: Temporal.PlainDate; step: 'drop' }
)

/** Text with its one date in bold. */
export type Emphasized = { after: string; before: string; strong: string }

export type ActivityEmailText = {
  /** What stands between the greeting and the question. */
  lead: readonly (Emphasized | string)[]
  question: string
  /** Under the question, above the buttons. */
  step: string
  subject: string
  /** Under the buttons. */
  thanks: string
}

const QUESTION = WAITING_TITLE.stay
const STEP = tied`Odpověď pak ještě potvrdíte na stránce.`
const THANKS = tied`Děkujeme, že nám dáte vědět.`

function unanswered(askedOn: Temporal.PlainDate): string {
  return tied`Dotaz jsme vám poslali ${formatPlainDate(askedOn)} a zatím od vás nemáme odpověď.`
}

/** The subject without the person's name, and the text of the e-mail. */
function textOf(email: ActivityEmail): ActivityEmailText {
  let asking = { question: QUESTION, step: STEP, thanks: THANKS }
  switch (email.step) {
    case 'question':
      return {
        ...asking,
        lead: [
          `${waitingReason('stay', null)} ${tied`Ptáme se i lidí, kteří na časopise pracují pořád.`}`,
        ],
        subject: QUESTION,
      }
    case 'first-reminder':
    case 'second-reminder': {
      let asked = email.isFirst
        ? unanswered(email.askedOn)
        : tied`Dotaz jsme vám poslali ${formatPlainDate(email.askedOn)}, jednou jsme ho připomněli a zatím od vás nemáme odpověď.`
      return {
        ...asking,
        lead: [`${waitingReason('stay', null)} ${asked}`],
        subject: `${email.isFirst ? 'Připomínka' : 'Druhá připomínka'}: ${QUESTION}`,
      }
    }
    case 'final-warning': {
      let from = formatPlainDate(email.dropsFrom)
      let web = email.hasRoles ? ` ${tied`Vaše jméno pak zmizí i ze stránky Redakce na webu.`}` : ''
      return {
        ...asking,
        lead: [
          {
            after: `${tied` vás přestaneme počítat do týmu Vedneměsíčníku.`}${web}`,
            before: tied`pokud nám neodpovíte, od `,
            strong: from,
          },
          unanswered(email.askedOn),
        ],
        subject: tied`Bez odpovědi s vámi od ${from} přestaneme počítat`,
      }
    }
    case 'drop':
      return {
        lead: [
          `${waitingReason('return', email.outsideSince)}${email.hasRoles ? ` ${WEB_FOLLOWS}` : ''}`,
        ],
        question: WAITING_TITLE.return,
        step: `${tied`Odkaz platí do ${formatPlainDate(email.returnsUntil)}.`} ${STEP}`,
        subject: tied`Už vás nepočítáme do týmu Vedneměsíčníku`,
        thanks: tied`Pokud se vrátit nechcete, nemusíte nic dělat. Děkujeme za spolupráci.`,
      }
  }
}

/**
 * The name ends the subject: two people may read one mailbox, and a list of mail that cuts the
 * subject short still shows what it is about.
 */
export function activityEmailText(email: ActivityEmail): ActivityEmailText {
  let text = textOf(email)
  return { ...text, subject: `${text.subject} · ${email.personName}` }
}

export const NAME_LABEL = 'Jméno:'
export const ACTIVITY_QUESTION_LINE = 'Máte dotaz? Odpovězte na tento e-mail.'
export const ACTIVITY_REASON_LINE =
  'Tento e-mail jsme vám poslali, protože tuto adresu máme u vašeho jména mezi lidmi, se kterými Vedneměsíčník spolupracuje.'

/**
 * The words of the five e-mails of the activity question (`22g`–`22k`), settled with the copywriter
 * (`8yswcqah`). They share the page's (`activity-text.ts`), and like it never say _v redakci_ of the
 * person asked. A subject stays plain, without the non-breaking spaces of `tied`.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { waitingReason, WAITING_TITLE, WEB_FOLLOWS } from './activity-text.ts'
import { formatPlainDate, fromPlainDate } from './time.ts'

/** An e-mail of the activity question to send, with the dates it tells. */
export type ActivityEmail = {
  /** Whether the person has a role, and so the web shows them. */
  hasRoles: boolean
  /** The row's ID, the same on every attempt: the mail service's idempotency key. */
  noticeId: string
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
const STEP = tied`Volbu ještě potvrdíte na stránce.`
const NO_ANSWER = tied`Odpověď zatím nemáme.`
const WHY_ASKED_AGAIN = tied`Často se stává, že někdo skončí nebo si dá pauzu a my se o tom nedozvíme. Proto se čas od času ptáme, s kým můžeme dál počítat.`

export function activityEmailText(email: ActivityEmail): ActivityEmailText {
  let asking = { question: QUESTION, step: STEP, thanks: tied`Děkujeme, že nám dáte vědět.` }
  switch (email.step) {
    case 'question':
      return {
        ...asking,
        lead: [
          tied`čas od času se ptáme, s kým můžeme při přípravě Vedneměsíčníku dál počítat. Často se totiž stává, že někdo skončí nebo si dá pauzu a my se o tom nedozvíme. Ptáme se proto i těch, kdo na časopise pracují dál.`,
        ],
        subject: 'Chcete s Vedneměsíčníkem pokračovat?',
      }
    case 'first-reminder':
    case 'second-reminder':
      return email.isFirst
        ? {
            ...asking,
            lead: [
              tied`${formatPlainDate(email.askedOn)} jsme vám poslali dotaz, jestli chcete s Vedneměsíčníkem pokračovat. ${NO_ANSWER}`,
              WHY_ASKED_AGAIN,
            ],
            subject: 'Připomínáme se. Chcete pokračovat?',
          }
        : {
            ...asking,
            lead: [
              tied`vracíme se ještě jednou k dotazu ${fromPlainDate(email.askedOn)}, jestli chcete s Vedneměsíčníkem pokračovat. ${NO_ANSWER}`,
              WHY_ASKED_AGAIN,
            ],
            subject: 'Ještě jednou se ptáme, zda pokračujete',
          }
    case 'final-warning': {
      let day = formatPlainDate(email.dropsFrom)
      let web = email.hasRoles
        ? ` ${tied`V takovém případě zmizí i vaše jméno ze stránky Redakce na webu.`}`
        : ''
      return {
        ...asking,
        lead: [
          tied`na náš dotaz ${fromPlainDate(email.askedOn)}, jestli chcete s Vedneměsíčníkem pokračovat, nám zatím nepřišla odpověď.`,
          {
            after: `${tied`. Pokud nám do té doby odpověď nepřijde, přestaneme vás počítat do týmu Vedneměsíčníku.`}${web}`,
            before: tied`Dejte nám prosím vědět ještě před `,
            strong: day,
          },
        ],
        subject: `Dejte nám prosím vědět před ${day}`,
      }
    }
    case 'drop':
      return {
        lead: [
          `${waitingReason('return', email.outsideSince)}${email.hasRoles ? ` ${WEB_FOLLOWS}` : ''}`,
        ],
        question: WAITING_TITLE.return,
        step: `${tied`Odkaz platí do ${formatPlainDate(email.returnsUntil)} včetně.`} ${STEP}`,
        subject: 'Chcete se k Vedneměsíčníku vrátit?',
        thanks: tied`Pokud se vrátit nechcete, nemusíte nic dělat. Děkujeme za spolupráci.`,
      }
  }
}

export const ACTIVITY_QUESTION_LINE = 'Máte dotaz? Odpovězte na tento e-mail.'
export const ACTIVITY_REASON_LINE =
  'Tento e-mail jsme vám poslali, protože v seznamu lidí kolem Vedneměsíčníku máme u vašeho jména tuto adresu.'

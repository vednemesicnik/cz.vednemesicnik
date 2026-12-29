import { formatDate } from '../domain/dates.ts'
import type { Hellers } from '../domain/public/money.ts'
import { formatAmountWithCurrency } from '../domain/public/money.ts'
import type { RecurrencePlan } from '../domain/recurrence.ts'
import { nextIssueOn } from '../domain/recurrence.ts'
import { invoices as invoiceCount } from './public/plurals.ts'
import { firingPlans, rules } from './recurrence-labels.ts'

/**
 * The sentences the delete dialog is made of.
 *
 * *"Zákaz s cestou dál. Dialog nevrací jen 'nelze' — vyčíslí, co drží odběratele
 * v systému."* Which is why this is a module and not markup: what the refusal says depends
 * on which of the two things holds the record, and each combination gets a different
 * reason, a different tally and a different way out.
 */

/**
 * One line of the tally: the figure, and what it means.
 *
 * Split in two because the design sets the number apart — it is the thing being counted,
 * and the sentence beside it is why that count matters.
 */
export type DeletionCount = {
  detail: string
  figure: string
}

/**
 * Why the record cannot go, in the words that fit the case that is actually true.
 *
 * Three, because the two blockers occur apart. The accounting half is simply absent from
 * the rules-only sentence: nothing has been issued, so there is no document to appeal to,
 * and saying so anyway would be reaching for a reason that does not apply.
 */
export function deletionReason(invoices: number, plans: number): string {
  let closing = 'Smazat jde jen odběratel bez jediné faktury a bez pravidla.'

  if (invoices > 0 && plans > 0) {
    return `Drží ho dvě věci: faktury, které musí zůstat v účetnictví, a pravidla, ze kterých další faktury vzniknou. ${closing}`
  }
  if (invoices > 0) {
    return `Má vystavené faktury a ty musí zůstat v účetnictví. ${closing}`
  }

  return `Faktura mu ještě žádná nevznikla, ale je v opakovaném pravidle — a z toho faktury vzniknou. ${closing}`
}

/**
 * "faktur · nezaplaceno 16 800 Kč, z toho 1 po splatnosti", or null when there are none.
 *
 * One amount, and it is the same one the list's *dluží* column shows — everything issued
 * and unpaid, whether or not its date has passed. The overdue figure stands beside it as a
 * count with no money of its own, so the dialog never carries two numbers that look alike
 * and mean different things.
 */
export function invoiceCounts(
  count: number,
  outstanding: Hellers,
  overdue: number,
): DeletionCount | null {
  if (count === 0) return null

  let noun = invoiceCount(count).replace(/^\d+\s/, '')
  if (outstanding === 0) return { detail: `${noun} · vše zaplaceno`, figure: String(count) }

  return {
    detail: `${noun} · nezaplaceno ${formatAmountWithCurrency(outstanding)}, ${
      overdue === 0 ? 'vše ve splatnosti' : `z toho ${overdue} po splatnosti`
    }`,
    figure: String(count),
  }
}

/**
 * "běžící pravidla, nejbližší vystavení 1. 8. 2026 · 2 ukončená", or null when there are
 * none at all.
 *
 * A single rule is named, because at one the name is the useful fact and "1 běžící
 * pravidlo" on its own is not. It also says *první vystavení* rather than *nejbližší* when
 * the rule has yet to write anything — the two are the same date and a different promise.
 */
/** "pravidlo" / "pravidla" / "pravidel" — the noun `rules` picks, without its number. */
function countedRules(count: number): string {
  return rules(count).replace(/^\d+\s/, '')
}

export function planCounts(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): DeletionCount | null {
  if (plans.length === 0) return null

  let running = firingPlans(plans, today)
  let ended = plans.filter((plan) => plan.ended !== null).length

  if (running.length === 0) {
    // Declined off `rules`, which knows Czech counts all three ways — "1 pravidla" was the
    // kind of thing a hard-coded plural produces.
    return {
      detail: `${countedRules(plans.length)}, žádné nevystavuje`,
      figure: String(plans.length),
    }
  }

  let only = running.length === 1 ? running[0] : undefined
  if (only !== undefined) {
    let on = nextIssueOn(only, today)
    let when = only.issued === 0 ? 'první vystavení' : 'nejbližší vystavení'

    return {
      detail: `běžící pravidlo „${only.name}“${on === null ? '' : `, ${when} ${formatDate(on)}`}`,
      figure: '1',
    }
  }

  let soonest = running
    .flatMap((plan) => {
      let on = nextIssueOn(plan, today)
      return on === null ? [] : [on]
    })
    .toSorted(Temporal.PlainDate.compare)[0]

  return {
    detail: [
      'běžící pravidla',
      soonest === undefined ? null : `nejbližší vystavení ${formatDate(soonest)}`,
    ]
      .filter((part) => part !== null)
      .join(', ')
      .concat(ended === 0 ? '' : ` · ${ended} ukončená`),
    figure: String(running.length),
  }
}

/**
 * What archiving would do, said in this customer's own numbers.
 *
 * The design puts it here rather than making somebody find it on the recurrence tab, and
 * the half that matters is the rules: archiving pauses them and coming back does not start
 * them again. With no rule to pause, that whole clause is untrue and goes.
 */
/**
 * The same sentence again, but as a clause after a colon — "Archivovat: zmizí z výběru…".
 *
 * A separate function rather than a second wording, because it is one sentence used in two
 * places and two copies of it would drift apart at the first edit.
 */
export function asClause(sentence: string): string {
  return sentence.charAt(0).toLowerCase() + sentence.slice(1)
}

export function archiveOffer(running: number): string {
  if (running === 0) {
    return 'Zmizí z výběru při vystavování faktury, historie zůstane. Vrátit z archivu jde kdykoliv.'
  }

  let plural = running === 1 ? 'pravidlo se pozastaví' : `${rules(running)} se pozastaví`
  let resume = running === 1 ? 'pravidlo se ale samo nerozjede' : 'pravidla se ale samy nerozjedou'

  return `Zmizí z výběru při vystavování faktury a jeho ${plural}. Historie i pravidla zůstanou; vrátit z archivu jde kdykoliv — ${resume}.`
}

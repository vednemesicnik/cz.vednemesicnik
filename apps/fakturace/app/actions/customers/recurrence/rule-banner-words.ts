import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { formatDate } from '../../../domain/dates.ts'
import type { Invoice, RefusedSigner } from '../../../domain/invoice.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import type { LeftDraft } from '../../../domain/scheduled-act.ts'

/* What the bands over a standing order say (`1j`, `1v`, `1k`). */

/** What an order that has run out says of its end. */
export function exhaustedText({ end }: Pick<RecurrencePlan, 'end'>): string {
  let what =
    end.kind === 'after-count'
      ? datesPast(end.count)
      : end.kind === 'on-date'
        ? tied`Pravidlo skončilo k ${formatDate(end.on)}.`
        : ''
  return tied`${what} Pokud chcete pokračovat, posuňte konec pravidla.`
}

function datesPast(count: number): string {
  if (count === 1) return tied`Jediný termín už proběhl.`
  return count < 5
    ? tied`Proběhly všechny ${count} termíny.`
    : tied`Proběhlo všech ${count} termínů.`
}

export type LeftDraftText = {
  /** The reader fills the address in first. */
  isAddressToFill: boolean
  /** An administrator can appoint somebody else to sign. */
  isSignerToChange: boolean
  sentences: string[]
}

/**
 * Why an invoice was left as a draft and what the reader does about it.
 *
 * @param missing The parts of the address the customer lacks today, or null once it is whole.
 * @param next The next date, when the rule would leave a draft again; null when none is to come.
 * @param isSignerAppointed Whether the account that could not sign is still the one that signs.
 */
export function leftDraftText({
  draft: { isAddressMissing, signer },
  isAdministrator,
  isSignerAppointed,
  missing,
  next,
}: {
  draft: Pick<LeftDraft, 'isAddressMissing' | 'signer'>
  isAdministrator: boolean
  isSignerAppointed: boolean
  missing: string | null
  next: Temporal.PlainDate | null
}): LeftDraftText {
  let isAddressToFill = missing !== null
  let day = next === null ? null : formatDate(next)

  if (missing !== null) {
    let lacks = tied`V adrese odběratele chybí ${missing}.`
    if (signer !== null) {
      return {
        isAddressToFill,
        isSignerToChange: false,
        sentences: [
          lacks,
          tied`Fakturu se navíc nepodařilo podepsat účtem ${signer.name}.`,
          tied`Doplňte údaje u odběratele a fakturu z konceptu vystavte sami.`,
          ...(day === null
            ? []
            : [
                tied`Dokud nebude v pořádku adresa i účet pro podpis, vznikne i ${day} jen koncept.`,
              ]),
        ],
      }
    }
    return {
      isAddressToFill,
      isSignerToChange: false,
      sentences: [
        lacks,
        tied`Doplňte údaje u odběratele a vystavte fakturu z konceptu.`,
        ...(day === null ? [] : [tied`Bez úplné adresy vznikne i ${day} jen koncept.`]),
      ],
    }
  }

  if (signer !== null) {
    let isSignerToChange = isSignerAppointed && next !== null
    return {
      isAddressToFill,
      isSignerToChange: isSignerToChange && isAdministrator,
      sentences: [
        signerText(signer),
        tied`Fakturu můžete z konceptu vystavit sami se svým jménem a podpisem.`,
        ...(isSignerToChange && day !== null
          ? [
              isAdministrator
                ? tied`Pokud v Nastavení nevyberete jiného podepisujícího, může i ${day} vzniknout jen koncept.`
                : tied`Pokud správce Fakturace v Nastavení nevybere jiného podepisujícího, může i ${day} vzniknout jen koncept.`,
            ]
          : []),
      ],
    }
  }

  return {
    isAddressToFill,
    isSignerToChange: false,
    sentences: [
      ...(isAddressMissing ? [tied`Adresa odběratele už je úplná.`] : []),
      tied`Vystavte fakturu z konceptu.`,
      ...(day === null ? [] : [tied`Další termín je ${day}.`]),
    ],
  }
}

function signerText({ name, standing }: RefusedSigner): string {
  return standing === 'outside'
    ? tied`Účet pro podpis ${name} nebyl v žádné skupině s přístupem k fakturám.`
    : tied`Po dobu 24 hodin se nepodařilo ověřit, zda účet pro podpis ${name} patří do některé skupiny s přístupem k fakturám.`
}

/**
 * What the band about other things says of the address the customer lacks: with it missing, the rule
 * leaves drafts instead of invoices.
 *
 * @param next The next date, when the rule would leave one draft more; null when none is to come.
 */
export function addressText(missing: string, next: Temporal.PlainDate | null): string {
  let lacks = tied`V adrese odběratele chybí ${missing}.`
  return next === null
    ? tied`${lacks} K vystavení faktury je potřeba úplná adresa odběratele.`
    : tied`${lacks} Bez úplné adresy vznikne i ${formatDate(next)} jen koncept.`
}

/** Why a draft of several waits, after its date in the list. */
export function draftReason({ isAddressMissing, isWanted, signer }: LeftDraft): string {
  if (!isWanted && isAddressMissing) return tied`adresa odběratele nebyla úplná`
  if (signer !== null) {
    return signer.standing === 'outside'
      ? tied`účet pro podpis nebyl v žádné skupině s přístupem`
      : tied`členství účtu pro podpis ve skupině se nepodařilo ověřit`
  }
  return tied`čeká na kontrolu`
}

/** What to do with the drafts and the invoices of the list, and when the next one comes. */
export function waitingAdvice({
  drafts,
  missing,
  next,
  plan,
  unsent,
}: {
  drafts: readonly LeftDraft[]
  /** The parts of the address the customer lacks today, or null when it is whole. */
  missing: string | null
  next: Temporal.PlainDate | null
  plan: Pick<RecurrencePlan, 'outcome'>
  unsent: readonly Invoice[]
}): string {
  let sentences = [
    drafts.length === 0
      ? null
      : drafts.length === 1
        ? tied`Koncept zkontrolujte a vystavte z něj fakturu, nebo ho smažte.`
        : tied`Koncepty zkontrolujte a vystavte z nich faktury, nebo nepotřebné koncepty smažte.`,
    unsent.length === 0
      ? null
      : unsent.length === 1
        ? tied`Fakturu odešlete odběrateli.`
        : tied`Vystavené faktury odešlete odběrateli.`,
    next === null
      ? null
      : plan.outcome === 'draft'
        ? tied`Další koncept vznikne ${formatDate(next)}.`
        : missing === null
          ? tied`Příští faktura se vystaví ${formatDate(next)}.`
          : null,
    missing === null
      ? null
      : addressText(missing, plan.outcome === 'issued' && drafts.length > 0 ? next : null),
  ]
  return sentences.filter((sentence) => sentence !== null).join(' ')
}

import {
  GROUP_CHANGE_SHOWS,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { keepOneLetterWords, tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  canHaveNoGroup,
  ENROLMENT_KIND,
  MEMBERSHIP_KIND,
  type RequestKind,
} from '../../../domain/request-kinds.ts'

/** `20f`: who decides what, said before the list of kinds. */
export const KINDS_LEAD = tied`Přístup ke každému druhu žádostí mají jen členové příslušné skupiny Google. Výjimkou jsou žádosti o účet, ke kterým má vždy přístup i správce.`

/** `20f`: no group can be set while the deployment names no membership service. */
export const NOT_CONNECTED_NOTE = tied`Skupiny zatím nejde nastavit. O žádostech o účet může rozhodovat jen správce.`

/** `20f`: what the one administrator may do, said before their row. */
export const ADMINISTRATOR_LEAD = tied`Správce mění Nastavení a vždy může rozhodovat o žádostech o účet.`

/** `20f`: the meta line of a kind with no group. */
export const NO_GROUP_LINE = 'bez skupiny'

/**
 * `20f`: the line under a kind's group that says who else decides it, the administrator for a kind
 * they always decide; for another kind without a group, that its form is closed; `null` for none.
 */
export function deciderLine(kind: RequestKind, hasGroup: boolean): string | null {
  if (kind.isDecidedByAdministrator) {
    return hasGroup ? tied`Rozhodovat může i správce.` : tied`Rozhodovat může jen správce.`
  }
  return hasGroup ? null : tied`Formulář je zavřený, dokud skupinu nenastavíte.`
}

/** `20f`: the note under a kind whose group the membership service does not know. */
export function unknownGroupNote(kind: RequestKind, group: string): string {
  let first = unknownGroupMessage(group)
  return kind.isDecidedByAdministrator
    ? tied`${first} Bez ověření členství může o žádostech o ${kind.queueObject} rozhodovat jen správce.`
    : tied`${first} Bez ověření členství žádosti o ${kind.queueObject} nikdo nevidí.`
}

/** What a kind's group is for, after _pro_. */
function requestsOf(kind: RequestKind): string {
  if (kind.id === ENROLMENT_KIND.id) return tied`přihlášky do redakce`
  if (kind.id === MEMBERSHIP_KIND.id) return tied`přihlášky do spolku`
  return tied`žádosti o ${kind.queueObject}`
}

/** `20w`: the dialog's title. */
export function groupDialogTitle(kind: RequestKind): string {
  return `Skupina pro ${requestsOf(kind)}`
}

/** `20f`: what _Upravit_ on a kind's row edits, for a screen reader. */
export function editedGroup(kind: RequestKind): string {
  return `výběr skupiny pro ${requestsOf(kind)}`
}

/**
 * `20w`: what a change of the group does to the people who see the queue.
 *
 * @param isOpening The kind's first group, which opens its public form.
 */
export function groupHint(kind: RequestKind, isOpening: boolean): string {
  if (isOpening) {
    return tied`Členové skupiny uvidí žádosti o ${kind.queueObject}, budou je vyřizovat a na adresu skupiny budou chodit upozornění. Uložením se formulář otevře pro všechny. Skupinu pak půjde vyměnit, ne odebrat.`
  }
  return canHaveNoGroup(kind)
    ? tied`Členové skupiny uvidí žádosti o ${kind.queueObject} a budou o nich moct rozhodovat. Když pole necháte prázdné, bude o nich moct rozhodovat jen správce. ${GROUP_CHANGE_SHOWS}`
    : tied`Po změně uvidí žádosti o ${kind.queueObject} a budou o nich moct rozhodovat jen členové nové skupiny. ${GROUP_CHANGE_SHOWS}`
}

/** `20w`: an empty field, for a kind nobody would see without a group. */
export function groupMissingMessage(kind: RequestKind): string {
  return tied`Zadejte adresu skupiny. Bez skupiny by žádosti o ${kind.queueObject} nikdo neviděl.`
}

/** `20w`: the dialog's submit. */
export function saveGroupLabel(isOpening: boolean): string {
  return isOpening ? tied`Uložit a otevřít formulář` : 'Uložit'
}

/** `20f`: the report after a save. */
export function savedToast(group: string | null, isOpening: boolean): string {
  if (isOpening) return tied`Skupina je uložená a formulář je otevřený.`
  return group === null ? tied`Skupina je odebraná.` : tied`Skupina je uložená.`
}

/** `20f`: one line of _Změny skupin_: what happened to which kind's group. */
export function changeLine(
  kind: RequestKind | null,
  oldGroup: string | null,
  newGroup: string | null,
): string {
  let object = kind === null ? 'žádosti' : `žádosti o ${kind.queueObject}`
  /* The kind's words come in as a value, which `tied` leaves as they are. */
  if (oldGroup === null)
    return keepOneLetterWords(`Nastavena skupina pro ${object}: ${newGroup ?? ''}`)
  if (newGroup === null) return keepOneLetterWords(`Odebrána skupina pro ${object}: ${oldGroup}`)
  return keepOneLetterWords(`Změněna skupina pro ${object}: ${oldGroup} → ${newGroup}`)
}

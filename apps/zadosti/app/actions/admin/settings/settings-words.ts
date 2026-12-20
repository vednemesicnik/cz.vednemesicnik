import { keepOneLetterWords, tied } from '@vednemesicnik/ui/public/typography.ts'

import { canHaveNoGroup, type RequestKind } from '../../../domain/request-kinds.ts'

/** `20f`: who decides what, said before the list of kinds. */
export const KINDS_LEAD = tied`Přístup ke každému druhu žádostí mají jen členové příslušné skupiny Google. Výjimkou jsou žádosti o účet, ke kterým má vždy přístup i správce.`

/** `20f`: no group can be set while the deployment names no membership service. */
export const NOT_CONNECTED_NOTE = tied`Skupiny zatím nejde nastavit. O žádostech o účet může rozhodovat jen správce.`

/** `20f`: the meta line of a kind with no group. */
export const NO_GROUP_LINE = 'bez skupiny'

/**
 * `20f`: the line under a kind's group that says who else decides it: the administrator for a kind
 * they always decide, nobody for another kind without a group; `null` for none.
 */
export function deciderLine(kind: RequestKind, hasGroup: boolean): string | null {
  if (kind.isDecidedByAdministrator) {
    return hasGroup ? tied`Rozhodovat může i správce.` : tied`Rozhodovat může jen správce.`
  }
  return hasGroup ? null : tied`Žádosti o ${kind.queueObject} nikdo nevidí.`
}

/** `20f`: the note under a kind whose group the membership service does not know. */
export function unknownGroupNote(kind: RequestKind, group: string): string {
  let first = keepOneLetterWords(
    `Požádejte správce domény o povolení ověřování členství ve skupině ${group}.`,
  )
  return kind.isDecidedByAdministrator
    ? tied`${first} Bez ověření členství může o žádostech o ${kind.queueObject} rozhodovat jen správce.`
    : tied`${first} Bez ověření členství žádosti o ${kind.queueObject} nikdo nevidí.`
}

/** `20w`: the dialog's title. */
export function groupDialogTitle(kind: RequestKind): string {
  return tied`Skupina pro žádosti o ${kind.queueObject}`
}

/** `20w`: what a change of the group does to the people who see the queue. */
export function groupHint(kind: RequestKind): string {
  return canHaveNoGroup(kind)
    ? tied`Členové skupiny uvidí žádosti o ${kind.queueObject} a budou o nich moct rozhodovat. Když pole necháte prázdné, bude o nich moct rozhodovat jen správce. Změna se projeví do deseti minut.`
    : tied`Po změně uvidí žádosti o ${kind.queueObject} a budou o nich moct rozhodovat jen členové nové skupiny. Změna se projeví do deseti minut.`
}

/** `20w`: an empty field, for a kind nobody would see without a group. */
export function groupMissingMessage(kind: RequestKind): string {
  return tied`Zadejte adresu skupiny. Bez skupiny by žádosti o ${kind.queueObject} nikdo neviděl.`
}

/** `20f`: the report after a save. */
export function savedToast(group: string | null): string {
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

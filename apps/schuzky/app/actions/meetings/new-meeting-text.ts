import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { invitationsText } from '../../domain/public/counts.ts'

/* The words of `12a`, and where the canvas draws none, the copywriter's (thread `pstomi96`). */
export const MEETING_CAP_MESSAGE = tied`Další schůzku můžete založit zítra. Dnes jste už založili 10 schůzek.`

export function noticeCapMessage(remaining: number): string {
  return remaining === 0
    ? tied`Schůzku založte zítra. Dnes už za vás aplikace odeslala 300 e-mailů.`
    : tied`Pozvěte méně lidí nebo schůzku založte zítra. Dnes můžete poslat ještě ${invitationsText(remaining)}.`
}

export const GROUPS_UNAVAILABLE_MESSAGE = tied`Zkuste schůzku založit později nebo místo skupiny zadejte e-mailové adresy jednotlivých lidí. Adresář spolku teď není dostupný.`

/** The toast of a meeting created with nobody else to invite, the open link on (`17b`). */
export const CREATED_MESSAGE = 'Schůzka je založená.'

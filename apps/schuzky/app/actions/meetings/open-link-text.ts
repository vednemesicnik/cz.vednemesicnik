import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The open link's toasts, the canvas's words (`17b`, `17g`; copy thread `uc6129by`). */
export const OPEN_LINK_MESSAGES = {
  alreadyOff: 'Otevřený odkaz už je vypnutý.',
  changed: tied`Otevřený odkaz se mezitím změnil. Aktuální odkaz můžete zkopírovat.`,
  joined: tied`Jste mezi pozvanými. Schůzku najdete i v přehledu.`,
  off: 'Otevřený odkaz je vypnutý.',
  on: 'Otevřený odkaz je zapnutý.',
  reissued: tied`Nasdílejte nový odkaz tam, kde jste sdíleli původní. Starý už neplatí.`,
}

/** `17h`'s toast after the removal (copy `uc6129by`). */
export function removedMessage(who: string): string {
  return tied`Odebráno z pozvaných: ${who}.`
}

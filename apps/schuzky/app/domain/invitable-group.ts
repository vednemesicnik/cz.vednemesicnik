import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/*
 * The words of _Skupiny k pozvání_ in Settings: the list (`16a`), its empty states (`16f`) and why
 * a group is not added (`16g`).
 */

export const INVITABLE_LEAD = tied`Při zakládání schůzky se nabízejí lidé s účtem na doméně a skupiny z tohoto seznamu. Účty aplikací se nenabízejí. Odebrání skupiny se dřívějších pozvánek nedotkne.`

export const NO_INVITABLE_GROUP = tied`Zatím žádná. Pozvat jde zatím jen jednotlivé lidi.`

/** In place of the form while the app's account is not connected: no group could be checked. */
export function addNeedsAccountText(expectedEmail: string): string {
  return tied`Skupinu půjde přidat, až bude připojený účet ${shortAccount(expectedEmail)}. Bez něj nejde ověřit, kdo v ní je.`
}

export function invitableHint(domain: string): string {
  return tied`Skupina Google na doméně ${domain}, která své členy ukazuje celé doméně.`
}

/** The status line while Google is asked about the group; the button keeps its word. */
export const CHECKING_GROUP = tied`Skupina se ověřuje…`

/** Why a group was not added: the sentence at the field and, for a closed one, the note under it. */
export type GroupRefusal = { error: string; note?: { text: string; title: string } }

const OPENING = tied`Otevřít ji může ten, kdo spravuje skupinu nebo Google Workspace, v nastavení „Kdo může zobrazit členy“. Členy i jejich adresy, také ty mimo doménu, pak uvidí každý na doméně. Některé skupiny mají zůstat zavřené.`

/**
 * A group whose members cannot all be read. Google answers alike for one that does not exist and
 * for one that hides its members, so the first sentence claims only what is true of both and the
 * note starts with a condition.
 *
 * @param closedGroup The nested group the reading ended at; `null` when it is the one added.
 */
export function closedGroupRefusal(closedGroup: string | null): GroupRefusal {
  if (closedGroup === null) {
    return {
      error: tied`Zkontrolujte adresu skupiny. Google pod ní neukazuje žádnou skupinu, jejíž členy vidí celá doména.`,
      note: {
        text: `${tied`Lidi z ní zvěte jednotlivě.`} ${OPENING}`,
        title: tied`Když je adresa správně, skupina je zavřená`,
      },
    }
  }
  return {
    error: tied`Zvěte lidi z této skupiny jednotlivě. Patří do ní skupina ${closedGroup}, jejíž členy nevidí celá doména.`,
    note: { text: OPENING, title: tied`Skupina uvnitř je zavřená` },
  }
}

export const DIRECTORY_DOWN_REFUSAL: GroupRefusal = {
  error: tied`Zkuste skupinu přidat za chvíli znovu. Adresář spolku teď není dostupný.`,
}

/** The account was disconnected after the form was drawn. */
export function accountGoneRefusal(expectedEmail: string): GroupRefusal {
  return {
    error: tied`Připojte nejdřív účet ${shortAccount(expectedEmail)}. Bez něj skupinu nejde ověřit.`,
  }
}

/** The toast after _Odebrat_ (`16b`). */
export function removedGroupMessage(email: string, name: string | null): string {
  return tied`Skupina ${name === null ? email : `„${name}“`} se v Nové schůzce už nenabízí.`
}

import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/*
 * The words of _Skupiny k pozvání_ in Settings: the list (`16a`), its empty states (`16f`) and why
 * a group is not added (`16g`).
 */

export const INVITABLE_LEAD = tied`Při zakládání schůzky se nabízejí lidé s účtem na doméně a skupiny z tohoto seznamu. Žádosti aplikací se nenabízejí. Odebrání skupiny se dřívějších pozvánek nedotkne.`

export const NO_INVITABLE_GROUP = tied`Zatím žádná. Pozvat jde jen jednotlivé lidi.`

/** In place of the form while the app's account is not connected: no group could be checked. */
export function addNeedsAccountText(expectedEmail: string): string {
  return tied`Skupinu půjde přidat, až bude připojený účet ${shortAccount(expectedEmail)}. Bez něj nejde ověřit, kdo v ní je.`
}

export function invitableHint(domain: string): string {
  return tied`Skupina Google na doméně ${domain}. Celá doména musí vidět členy této skupiny i všech skupin uvnitř.`
}

/** The status line while Google is asked about the group; the button keeps its word. */
export const CHECKING_GROUP = tied`Skupina se ověřuje…`

/** Why a group was not added: the sentence at the field and, for a closed one, the note under it. */
export type GroupRefusal = { error: string; note?: { text: string; title: string } }

const VISIBILITY = tied`Některé skupiny mají zůstat zavřené. Pokud členy uvidí každý s účtem na doméně, uvidí i jejich e-mailové adresy včetně adres mimo doménu. Ve Skupinách Google může volbu „Kdo může zobrazit členy“ změnit vlastník nebo správce skupiny nebo správce Google Workspace.`

/**
 * A group whose members cannot all be read. Google answers alike for one that does not exist, for a
 * person's address and for a group that hides its members, so the first sentence names both
 * possibilities and the note starts with a condition.
 *
 * @param closedGroup The nested group the reading ended at; `null` when it is the one added.
 */
export function closedGroupRefusal(closedGroup: string | null): GroupRefusal {
  if (closedGroup === null) {
    return {
      error: tied`Zkontrolujte adresu. Buď nepatří skupině, nebo členy skupiny nevidí celá doména.`,
      note: {
        text: `${tied`Lidi z ní zvěte jednotlivě.`} ${VISIBILITY}`,
        title: tied`Když je skupina zavřená`,
      },
    }
  }
  return {
    error: tied`Zvěte lidi jednotlivě. Do zadané skupiny patří i skupina ${closedGroup}. Její členy nevidí celá doména.`,
    note: { text: VISIBILITY, title: tied`Skupina uvnitř je zavřená` },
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

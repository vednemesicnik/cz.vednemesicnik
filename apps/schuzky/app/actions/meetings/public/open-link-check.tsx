import type { Handle } from 'remix/component'
import { clientEntry, on, ref } from 'remix/component'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type OpenLinkCheckProps = {
  /** The invitee field, which the link makes optional (`12a`). */
  inviteesId: string
  /** Checked as the form was sent, when a refused form comes back. */
  isChecked: boolean
  /** The open link's field. */
  name: string
  /** The field of _Pozvaní vidí, jak hlasovali ostatní_, which the link unchecks (`17a`). */
  votesName: string
}

/**
 * _Vytvořit otevřený odkaz_ (`12a`, `17a`). Checking it unchecks the votes choice, since anybody
 * may hold the link, unless the organiser has touched that choice; unchecking it gives the choice
 * back what it had. The invitee field's `aria-required` follows the box; the rest of `17a`, the
 * field's mark and the votes' hint, follows it in the form's CSS.
 */
export const OpenLinkCheck = clientEntry(
  import.meta.url,
  function OpenLinkCheck(handle: Handle<OpenLinkCheckProps>) {
    let votes: HTMLInputElement | null = null
    let isVotesTouched = false
    let hasUncheckedVotes = false

    function markInvitees(isOptional: boolean): void {
      document
        .getElementById(handle.props.inviteesId)
        ?.setAttribute('aria-required', isOptional ? 'false' : 'true')
    }

    function findVotes(input: HTMLInputElement): void {
      if (input.checked) markInvitees(true)
      let found = input.form?.elements.namedItem(handle.props.votesName)
      if (!(found instanceof HTMLInputElement) || found === votes) return
      votes = found
      votes.addEventListener(
        'change',
        () => {
          isVotesTouched = true
        },
        { signal: handle.signal },
      )
    }

    return () => {
      let { isChecked, name } = handle.props
      return (
        <Check
          defaultChecked={isChecked}
          hint={tied`Jeden odkaz pro skupinový chat nebo e-mailovou konferenci. Bez přihlášení lidé vyplní jméno a e-mail, u každého termínu uvedou, zda mohou, a hlas potvrdí odkazem z e-mailu. Otevřený odkaz uvidíte po založení schůzky.`}
          mix={[
            ref((node) => findVotes(node as HTMLInputElement)),
            on('change', (event) => {
              let input = event.currentTarget as HTMLInputElement
              markInvitees(input.checked)
              if (votes === null || isVotesTouched) return
              if (input.checked && votes.checked) {
                votes.checked = false
                hasUncheckedVotes = true
              } else if (!input.checked && hasUncheckedVotes) {
                votes.checked = true
                hasUncheckedVotes = false
              }
            }),
          ]}
          name={name}
        >
          Vytvořit otevřený odkaz
        </Check>
      )
    }
  },
)

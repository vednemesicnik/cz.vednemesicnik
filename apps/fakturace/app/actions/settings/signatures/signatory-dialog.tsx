import { FormDialog } from '@vednemesicnik/ui/form-dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Person } from '../../../domain/person.ts'
import { routes } from '../../../routes.ts'

/** The field of the choice: a person's id, or `NOBODY`. */
export const SIGNATORY_FIELD = 'person'

/** _Nikdo_, a word of its own, so that a form without the field appoints nobody by mistake. */
export const NOBODY = 'nobody'

/** Whom to choose from, with why the last choice was not saved. */
export type SignatoryQuestion = {
  error: string | null
  kind: 'signatory'
  /** Everybody who has ever signed in, in name order. */
  people: readonly Person[]
  selected: string
}

const HINT = tied`V seznamu jsou jen lidé, kteří se už do Fakturace přihlásili. Při uložení se ověří, že je vybraný člověk v některé ze skupin s přístupem.`

/** `9a`: who signs for the association. The focus starts on the choice as it stands. */
export function SignatoryDialog(handle: Handle<{ question: SignatoryQuestion }>) {
  return () => {
    let { error, people, selected } = handle.props.question
    /* Somebody who is not in the list any more leaves no row checked, so the focus takes the first. */
    let hasSelected = selected === NOBODY || people.some(({ id }) => id === selected)
    let focused = hasSelected ? selected : (people[0]?.id ?? NOBODY)
    let choice = (value: string) => ({
      autofocus: value === focused || undefined,
      checked: value === selected,
      name: SIGNATORY_FIELD,
      value,
    })

    return (
      <FormDialog action={routes.settings.signatures.appointSignatory.href()}>
        <DialogTitle>{tied`Kdo za spolek podepisuje`}</DialogTitle>
        <DialogBody>
          <FieldGroup error={error ?? undefined} hint={HINT}>
            <FieldGroupLegend>Účet</FieldGroupLegend>
            <RadioRowGroup>
              {people.map(({ displayName, email, id }) => (
                <RadioRow {...choice(id)}>
                  {displayName}
                  <RadioRowDetail>
                    <EmailAddress email={email} />
                  </RadioRowDetail>
                </RadioRow>
              ))}
              <RadioRow {...choice(NOBODY)}>
                Nikdo
                <RadioRowDetail>
                  {tied`Pravidlo opakování vystaví fakturu bez jména a podpisu.`}
                </RadioRowDetail>
              </RadioRow>
            </RadioRowGroup>
          </FieldGroup>
        </DialogBody>
        <DialogActions>
          <PendingSubmit
            cancel={{ hasFocus: false, href: routes.settings.index.href(), label: 'Zpět' }}
            label="Uložit"
            pendingLabel="Ukládá se…"
            size="sm"
          />
        </DialogActions>
      </FormDialog>
    )
  }
}

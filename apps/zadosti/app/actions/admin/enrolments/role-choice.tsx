import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { ACCEPT_FIELDS, needsRole } from '../../../domain/acceptance-form.ts'
import type { RosterPerson, RosterRole } from '../../../domain/roster.ts'

export type RoleChoiceProps = {
  chosenIds: readonly string[]
  isFocused: boolean
  isMissing: boolean
  /**
   * Whom the roles are for: `several` while it is still to be chosen, `null` for a new person, or
   * the one person on the roster it can be.
   */
  person: RosterPerson | 'several' | null
  /** In the order the web shows them. */
  roles: readonly RosterRole[]
}

/* One under another as in Publikace's form of a person; on a phone each is a row of its own height. */
const rolesStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  [PHONE]: { gap: 0 },
})

const NEW_HINT = tied`Vyberte aspoň jednu roli. Do hodiny bude jméno na webu u každé vybrané role.`

function hintFor(person: RoleChoiceProps['person']): string {
  if (person === 'several') {
    return tied`Vyberte aspoň jednu roli. Výběr je nepovinný jen u lidí, kteří už v redakci jsou a mají aspoň jednu roli.`
  }
  if (person === null || person.roles.length === 0) return NEW_HINT
  return person.isInNewsroom
    ? tied`Když žádnou nevyberete, zůstanou jen dosavadní.`
    : tied`Vyberte aspoň jednu roli. Můžete vybrat i dosavadní roli. Do hodiny bude jméno na webu u všech rolí.`
}

/**
 * The roles of the accepted person (`22d`, `22e`). None is chosen ahead, not even those they have:
 * the list is the same whoever is chosen, so the dialog works without a script.
 */
export function RoleChoice(handle: Handle<RoleChoiceProps>) {
  return () => {
    let { chosenIds, isFocused, isMissing, person, roles } = handle.props
    let isRequired = person === 'several' || needsRole(person ?? undefined)
    return (
      <FieldGroup
        error={isMissing ? tied`Vyberte aspoň jednu roli.` : undefined}
        hint={hintFor(person)}
        id="accepted-roles"
        isOptional={!isRequired}
        isRequired={isRequired}
      >
        <FieldGroupLegend>{isRequired ? 'Role' : tied`Nové role`}</FieldGroupLegend>
        <div mix={rolesStyle}>
          {roles.map(({ id, name }, index) => (
            <Check
              autofocus={isFocused && index === 0 ? true : undefined}
              defaultChecked={chosenIds.includes(id)}
              isRow
              key={id}
              name={ACCEPT_FIELDS.role}
              value={id}
            >
              {name}
            </Check>
          ))}
        </div>
      </FieldGroup>
    )
  }
}

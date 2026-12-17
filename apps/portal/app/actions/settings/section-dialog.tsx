import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'

import { routes } from '../../routes.ts'
import type { SectionErrors, SectionValues } from './sections/section-form.ts'
import { groupHint, KEEPER_CHECK, keeperCheckHint, NAME_MAX_LENGTH } from './section-words.ts'

/** The section's dialog (`20b`): a new one, or one that exists. */
export type SectionQuestion = {
  errors: SectionErrors
  /** The section that carries the mark now, other than this one; `null` when none does. */
  keeperName: string | null
  section: { id: number; isMarked: boolean; name: string } | null
  values: SectionValues
}

export type SectionDialogProps = { domain: string; question: SectionQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/**
 * `20b`, adding and editing a section: its name, its group and the mark. On the marked section the
 * mark's box stands checked and disabled, since the mark only moves; a disabled box is not sent,
 * and the store never takes the mark away on a save.
 */
export function SectionDialog(handle: Handle<SectionDialogProps>) {
  return () => {
    let { domain, question } = handle.props
    let { errors, keeperName, section, values } = question
    let isMarked = section?.isMarked === true
    let action =
      section === null
        ? routes.settings.sections.create.href()
        : routes.settings.sections.update.href({ id: String(section.id) })

    return (
      <Dialog maxWidth="480px">
        {/* A whole page (`data-rmx-document`): `autofocus` on a refused field only takes effect
            when a document loads. */}
        <form action={action} data-rmx-document method="post" mix={formStyle} noValidate>
          <CsrfField />
          <DialogTitle>
            {section === null ? 'Přidat sekci' : `Upravit sekci ${section.name}`}
          </DialogTitle>
          <DialogBody>
            <RequiredLegend />
            <Field error={errors.name} isRequired>
              <FieldLabel>Název</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={errors.name === undefined && section !== null ? undefined : true}
                maxlength={NAME_MAX_LENGTH}
                name="name"
                value={values.name}
              />
            </Field>
            <Field
              error={errors.group}
              hint={groupHint(section === null ? 'add' : 'edit', isMarked)}
              isRequired
            >
              <FieldLabel>Skupina Google</FieldLabel>
              <FieldInput
                autocapitalize="none"
                autocomplete="off"
                autocorrect="off"
                autofocus={
                  errors.name === undefined && errors.group !== undefined ? true : undefined
                }
                name="group"
                placeholder={`skupina@${domain}`}
                spellcheck={false}
                type="email"
                value={values.groupEmail}
              />
            </Field>
            <Check
              checked={isMarked || values.keepsContent}
              disabled={isMarked}
              hint={keeperCheckHint(isMarked, keeperName)}
              name="keepsContent"
              value="on"
            >
              {KEEPER_CHECK}
            </Check>
          </DialogBody>
          <DialogActions>
            <DialogCancel href={routes.settings.index.href()}>Zpět</DialogCancel>
            <Button size="sm" type="submit">
              {section === null ? 'Přidat sekci' : 'Uložit'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

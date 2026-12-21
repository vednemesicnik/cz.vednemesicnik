import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'

import type { RequestKind } from '../../../domain/request-kinds.ts'
import { routes } from '../../../routes.ts'
import { groupDialogTitle, groupHint, saveGroupLabel } from './settings-words.ts'

/** The group's dialog (`20w`): what the field holds, and why it was refused. */
export type GroupQuestion = {
  error?: string
  /** The kind's first group, which opens its public form. */
  isOpening: boolean
  kind: RequestKind
  value: string
}

export type GroupDialogProps = { domain: string; question: GroupQuestion }

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/**
 * `20w`: a kind's group, one field with no marks, as a dialog with one field is drawn. Saving asks
 * the membership service; the field may be left empty only where the kind may have no group.
 */
export function GroupDialog(handle: Handle<GroupDialogProps>) {
  return () => {
    let { domain, question } = handle.props
    let { error, isOpening, kind, value } = question

    return (
      <Dialog maxWidth="480px">
        {/* A whole page (`data-rmx-document`): `autofocus` on a refused field only takes effect
            when a document loads. */}
        <form
          action={routes.admin.settings.setGroup.href({ kind: kind.id })}
          data-rmx-document
          method="post"
          mix={formStyle}
          noValidate
        >
          <CsrfField />
          <DialogTitle>{groupDialogTitle(kind)}</DialogTitle>
          <DialogBody>
            <Field error={error} hint={groupHint(kind, isOpening)}>
              <FieldLabel>Skupina Google</FieldLabel>
              <FieldInput
                autocapitalize="none"
                autocomplete="off"
                autocorrect="off"
                autofocus
                name="group"
                placeholder={`skupina@${domain}`}
                spellcheck={false}
                type="email"
                value={value}
              />
            </Field>
          </DialogBody>
          <DialogActions>
            <DialogCancel href={routes.admin.settings.index.href()}>Zrušit</DialogCancel>
            <Button size="sm" type="submit">
              {saveGroupLabel(isOpening)}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

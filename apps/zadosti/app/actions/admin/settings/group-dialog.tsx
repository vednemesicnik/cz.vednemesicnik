import type { Handle } from 'remix/component'
import { FormDialog } from '@vednemesicnik/ui/form-dialog/component.tsx'
import { GroupAddressField } from '@vednemesicnik/ui/public/group-address-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'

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

/**
 * `20w`: a kind's group, one field with no marks, as a dialog with one field is drawn. Saving asks
 * the membership service; the field may be left empty only where the kind may have no group.
 */
export function GroupDialog(handle: Handle<GroupDialogProps>) {
  return () => {
    let { domain, question } = handle.props
    let { error, isOpening, kind, value } = question

    return (
      <FormDialog action={routes.admin.settings.setGroup.href({ kind: kind.id })} noValidate>
        <DialogTitle>{groupDialogTitle(kind)}</DialogTitle>
        <DialogBody>
          <GroupAddressField
            autofocus
            domain={domain}
            error={error}
            hint={groupHint(kind, isOpening)}
            value={value}
          />
        </DialogBody>
        <DialogActions>
          <DialogCancel href={routes.admin.settings.index.href()}>Zpět</DialogCancel>
          <Button size="sm" type="submit">
            {saveGroupLabel(isOpening)}
          </Button>
        </DialogActions>
      </FormDialog>
    )
  }
}

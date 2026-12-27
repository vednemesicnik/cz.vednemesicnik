import type { Handle } from 'remix/component'
import { FormDialog } from '@vednemesicnik/ui/form-dialog/component.tsx'
import { GroupAddressField } from '@vednemesicnik/ui/public/group-address-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'

import { NAME_MAX_LENGTH } from '../../domain/public/board-name.ts'
import { routes } from '../../routes.ts'
import { CHANGED_GROUP_HINT, LOCKED_KEY_HINT, NEW_GROUP_HINT } from './board-words.ts'
import type { BoardErrors, BoardValues } from './boards/board-form.ts'
import { NameAndKeyFields } from './public/name-and-key-fields.tsx'

/** The board's dialog: a new one (`20b`), or one that exists (`20c`). */
export type BoardQuestion = {
  /** The board edited, by its key and the name it has now, or `null` for a new one. */
  board: { key: string; name: string } | null
  errors: BoardErrors
  values: BoardValues
}

export type BoardDialogProps = {
  /** Without the `@`. */
  domain: string
  /** The app's own host, which the board's address is shown on. */
  host: string
  question: BoardQuestion
}

/* What stands before the key in a board's path. */
const BOARDS_PATH = routes.board.href({ key: '-' }).slice(0, -1)

/**
 * `20b` and `20c`, adding and editing a board: its name, its key and its group. The key is written
 * once, suggested from the name while it is typed, and stands locked in the edit, since the links
 * to the board's tasks carry it.
 */
export function BoardDialog(handle: Handle<BoardDialogProps>) {
  return () => {
    let { domain, host, question } = handle.props
    let { board, errors, values } = question
    let action =
      board === null
        ? routes.settings.boards.create.href()
        : routes.settings.boards.update.href({ key: board.key })
    let isGroupFocused =
      errors.name === undefined && errors.key === undefined && errors.group !== undefined

    return (
      <FormDialog action={action} noValidate>
        <DialogTitle>
          {board === null ? 'Přidat nástěnku' : `Upravit nástěnku ${board.name}`}
        </DialogTitle>
        <DialogBody>
          <RequiredLegend />
          {board === null ? (
            <NameAndKeyFields
              boardKey={values.key}
              boardsAddress={`${host}${BOARDS_PATH}`}
              errors={{ key: errors.key, name: errors.name }}
              isGroupFocused={isGroupFocused}
              name={values.name}
            />
          ) : (
            <>
              <Field error={errors.name} id="board-name" isRequired>
                <FieldLabel>Název</FieldLabel>
                <FieldInput
                  autocomplete="off"
                  autofocus={errors.name === undefined ? undefined : true}
                  maxlength={NAME_MAX_LENGTH}
                  name="name"
                  value={values.name}
                />
              </Field>
              <Field hint={LOCKED_KEY_HINT} id="board-key">
                <FieldLabel>Klíč do adresy</FieldLabel>
                <FieldInput isLocked value={board.key} />
              </Field>
            </>
          )}
          <GroupAddressField
            autofocus={isGroupFocused}
            domain={domain}
            error={errors.group}
            hint={board === null ? NEW_GROUP_HINT : CHANGED_GROUP_HINT}
            id="board-group"
            isRequired
            value={values.groupEmail}
          />
        </DialogBody>
        <DialogActions>
          <DialogCancel href={routes.settings.index.href()}>Zpět</DialogCancel>
          <Button size="sm" type="submit">
            {board === null ? 'Přidat nástěnku' : 'Uložit'}
          </Button>
        </DialogActions>
      </FormDialog>
    )
  }
}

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

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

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
      <Dialog maxWidth="480px">
        {/* A whole page (`data-rmx-document`): `autofocus` on a refused field only takes effect
            when a document loads. */}
        <form action={action} data-rmx-document method="post" mix={formStyle} noValidate>
          <CsrfField />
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
            <Field
              error={errors.group}
              hint={board === null ? NEW_GROUP_HINT : CHANGED_GROUP_HINT}
              id="board-group"
              isRequired
            >
              <FieldLabel>Skupina Google</FieldLabel>
              <FieldInput
                autocapitalize="none"
                autocomplete="off"
                autocorrect="off"
                autofocus={isGroupFocused ? true : undefined}
                name="group"
                placeholder={`skupina@${domain}`}
                spellcheck={false}
                type="email"
                value={values.groupEmail}
              />
            </Field>
          </DialogBody>
          <DialogActions>
            <DialogCancel href={routes.settings.index.href()}>Zpět</DialogCancel>
            <Button size="sm" type="submit">
              {board === null ? 'Přidat nástěnku' : 'Uložit'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

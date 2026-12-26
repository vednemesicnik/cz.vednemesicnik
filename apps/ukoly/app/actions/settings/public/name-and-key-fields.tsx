import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { createKeySuggestion } from '../../../domain/public/board-key.ts'
import { NAME_MAX_LENGTH } from '../../../domain/public/board-name.ts'

export type NameAndKeyFieldsProps = {
  /** The key as it was sent, or empty in a new dialog. */
  boardKey: string
  /** What stands before the key in a board's address: `ukoly.vednemesicnik.cz/boards/`. */
  boardsAddress: string
  errors: { key?: string; name?: string }
  /** The server's answer puts the focus on the group's field, below these two. */
  isGroupFocused: boolean
  name: string
}

const keyStyle = css({ fontWeight: 'var(--font-weight-semibold)' })

/**
 * A new board's name and key (`20b`), the key suggested from the name while it is typed
 * (`createKeySuggestion()`). The hint shows the address the key makes. Without the script the key is
 * written by hand and the server checks it the same.
 */
export const NameAndKeyFields = clientEntry(
  import.meta.url,
  function NameAndKeyFields(handle: Handle<NameAndKeyFieldsProps>) {
    let { boardKey, errors, name } = handle.props
    let suggestion = createKeySuggestion({
      isKeyRefused: errors.key !== undefined,
      key: boardKey,
      name,
    })
    let keyInput: HTMLInputElement | null = null

    function follow(typedName: string): void {
      if (keyInput === null) return
      suggestion.follow(typedName, keyInput.value)
      keyInput.value = suggestion.key()
      handle.update()
    }

    function write(typedKey: string): void {
      suggestion.write(typedKey)
      handle.update()
    }

    return () => {
      let { boardKey, boardsAddress, errors, isGroupFocused, name } = handle.props

      return (
        <>
          <Field error={errors.name} id="board-name" isRequired>
            <FieldLabel>Název</FieldLabel>
            <FieldInput
              autocomplete="off"
              autofocus={
                errors.name !== undefined || (errors.key === undefined && !isGroupFocused)
                  ? true
                  : undefined
              }
              defaultValue={name}
              maxlength={NAME_MAX_LENGTH}
              mix={on<HTMLInputElement, 'input'>('input', (event) =>
                follow(event.currentTarget.value),
              )}
              name="name"
            />
          </Field>
          <Field
            error={errors.key}
            hint={
              <>
                {boardsAddress}
                <span mix={keyStyle}>{suggestion.key().trim()}</span>
                {tied` · malá písmena bez diakritiky, číslice a pomlčka. Později nejde změnit.`}
              </>
            }
            id="board-key"
            isRequired
          >
            <FieldLabel>Klíč do adresy</FieldLabel>
            <FieldInput
              autocapitalize="none"
              autocomplete="off"
              autocorrect="off"
              autofocus={errors.name === undefined && errors.key !== undefined ? true : undefined}
              defaultValue={boardKey}
              mix={[
                ref((node) => {
                  keyInput = node as HTMLInputElement
                }),
                on<HTMLInputElement, 'input'>('input', (event) => write(event.currentTarget.value)),
              ]}
              name="key"
              spellcheck={false}
            />
          </Field>
        </>
      )
    }
  },
)

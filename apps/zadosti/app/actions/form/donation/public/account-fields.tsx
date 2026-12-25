import type { Handle } from 'remix/component'
import { clientEntry, on, ref } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { PENDING_WAIT_EVENT } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RepeatedFieldHead } from '@vednemesicnik/ui/public/repeated-field-head/component.tsx'
import { RepeatedFields } from '@vednemesicnik/ui/public/repeated-fields/component.tsx'
import { RepeatedFieldsLimit } from '@vednemesicnik/ui/public/repeated-fields-limit/component.tsx'

import { readBankAccount } from '../../../../domain/public/bank-account.ts'
import {
  type AccountProblem,
  MAX_ACCOUNTS,
  readDonationAccounts,
} from '../../../../domain/public/donation-accounts.ts'
import {
  ACCOUNT_LIMIT_NOTE,
  accountLabel,
  accountProblemText,
  ADD_ACCOUNT_LABEL,
  REMOVE_ACCOUNT_LABEL,
  removeAccountName,
} from '../../../../domain/public/donation-field-words.ts'
import { createAfterPress } from '../../../../ui/public/after-press.ts'

export type AccountFieldsProps = {
  /** The accounts as typed, one field each; at least one. A new array with every answer. */
  accounts: readonly string[]
  /** The place of the account the server's answer puts the focus on, or `null`. */
  focused: number | null
  /** What the server found wrong, by the account's place. */
  problems: readonly (AccountProblem | null)[]
}

type Row = {
  isFromServer: boolean
  key: number
  problem: AccountProblem | null
  /** What the field is drawn with; what is typed stays in the field. */
  value: string
}

/**
 * The accounts a donation came from (`10j`): a field each, _Odebrat_ at a field's label while there
 * is another, and _Přidat účet_ under the last one, up to ten.
 *
 * Without the browser runtime both buttons send the form with an `intent`, and the server draws
 * it again with a field more or less. In the browser they do it here, and a number is checked
 * when the donor leaves its field, while what they copy it from is still before them. The inputs
 * are uncontrolled and each row is keyed, so removing one keeps what was typed into the others.
 */
export const AccountFields = clientEntry(
  import.meta.url,
  function AccountFields(handle: Handle<AccountFieldsProps>) {
    let nextKey = 0
    /* The runtime writes a new answer into the same `handle.props`; the array is what is new. */
    let shown = handle.props.accounts
    let rows = rowsOf(handle.props)
    let isLocked = false
    let list: HTMLElement | null = null
    let afterPress = createAfterPress(handle.signal)

    function rowsOf({ accounts, problems }: AccountFieldsProps): Row[] {
      return accounts.map((value, index) => {
        let problem = problems[index] ?? null
        return { isFromServer: problem !== null, key: nextKey++, problem, value }
      })
    }

    function inputs(): HTMLInputElement[] {
      return list === null ? [] : [...list.querySelectorAll<HTMLInputElement>('input')]
    }

    function focusAt(index: number): void {
      handle.queueTask(() => inputs()[index]?.focus())
    }

    function add(): void {
      rows = [...rows, { isFromServer: false, key: nextKey++, problem: null, value: '' }]
      handle.update()
      focusAt(rows.length - 1)
    }

    function remove(key: number): void {
      let index = rows.findIndex((row) => row.key === key)
      if (index === -1) return
      /* A repeated account is no longer one when the other goes, and its error names a place. */
      rows = rows
        .filter((row) => row.key !== key)
        .map((row) => (typeof row.problem === 'object' ? { ...row, problem: null } : row))
      handle.update()
      focusAt(Math.min(index, rows.length - 1))
    }

    function show(key: number, problem: AccountProblem | null): void {
      rows = rows.map((row) => (row.key === key ? { ...row, isFromServer: false, problem } : row))
      handle.update()
    }

    function onLeave(key: number): void {
      afterPress(() => {
        let index = rows.findIndex((row) => row.key === key)
        let values = inputs().map((input) => input.value)
        if (index === -1) return
        let isEmpty = (values[index] ?? '').trim() === ''
        show(key, isEmpty ? null : (readDonationAccounts(values).problems.get(index) ?? null))
      })
    }

    function onType(key: number, value: string): void {
      let row = rows.find((each) => each.key === key)
      if (row === undefined || row.problem === null) return
      if (readBankAccount(value).ok) show(key, null)
    }

    return () => {
      if (handle.props.accounts !== shown) {
        shown = handle.props.accounts
        rows = rowsOf(handle.props)
      }
      let { focused } = handle.props

      return (
        <RepeatedFields
          mix={ref((node, signal) => {
            list = node as HTMLElement
            document.addEventListener(
              PENDING_WAIT_EVENT,
              (event) => {
                if (!(event.target as Element).contains(list)) return
                isLocked = (event as CustomEvent<boolean>).detail
                handle.update()
              },
              { signal },
            )
          })}
        >
          {rows.map((row, index) => (
            <Field
              error={row.problem === null ? undefined : accountProblemText(row.problem)}
              id={`donation-account-${row.key}`}
              isErrorReplacedByNoAnswer={row.isFromServer}
              key={row.key}
            >
              <RepeatedFieldHead>
                <FieldLabel>{accountLabel(index + 1, rows.length)}</FieldLabel>
                {rows.length === 1 ? null : (
                  <Button
                    aria-label={removeAccountName(index + 1)}
                    disabled={isLocked}
                    mix={on('click', (event) => {
                      event.preventDefault()
                      remove(row.key)
                    })}
                    name="intent"
                    size="sm"
                    type="submit"
                    value={`remove-${index}`}
                    variant="ghost"
                  >
                    {REMOVE_ACCOUNT_LABEL}
                  </Button>
                )}
              </RepeatedFieldHead>
              <FieldInput
                autocapitalize="characters"
                autocomplete="off"
                autocorrect="off"
                autofocus={index === focused ? true : undefined}
                defaultValue={row.value}
                mix={[
                  on<HTMLInputElement, 'blur'>('blur', () => onLeave(row.key)),
                  on<HTMLInputElement, 'input'>('input', (event) =>
                    onType(row.key, event.currentTarget.value),
                  ),
                ]}
                name="account"
                required={index === 0}
                spellcheck={false}
                type="text"
              />
            </Field>
          ))}
          {rows.length < MAX_ACCOUNTS ? (
            <Button
              disabled={isLocked}
              mix={on('click', (event) => {
                event.preventDefault()
                add()
              })}
              name="intent"
              size="sm"
              type="submit"
              value="add"
              variant="outline"
            >
              {ADD_ACCOUNT_LABEL}
            </Button>
          ) : (
            <RepeatedFieldsLimit>{ACCOUNT_LIMIT_NOTE}</RepeatedFieldsLimit>
          )}
        </RepeatedFields>
      )
    }
  },
)

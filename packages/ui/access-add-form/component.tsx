import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { Button } from '../public/button/component.tsx'
import { FieldInput } from '../public/field-input/component.tsx'
import { FieldLabel } from '../public/field-label/component.tsx'
import { Field } from '../public/field/component.tsx'
import { SegmentedChoiceOption } from '../public/segmented-choice-option/component.tsx'
import { SegmentedChoice } from '../public/segmented-choice/component.tsx'

/** What the form adds: a named account or a Google group, both by their address. */
export type AccessKind = 'account' | 'group'

export type AccessAddFormProps = {
  /** Where the form is sent with `kind` and `email`, by `POST`. */
  action: string
  /** The hint under the account's address, which says what an added account becomes. */
  accountHint: RemixNode
  /** Without the `@`. */
  domain: string
  /** The field's error, when the server refused what was sent. */
  error?: string
  /** The kind chosen, _Účet_ unless the refused form chose otherwise. */
  kind?: AccessKind
  /** What was typed, when the server refused it. */
  value?: string
}

/*
 * One field for both kinds: the label and the hint follow the switch above it, by the switch's
 * own state, so it works before and without a script.
 */
const formStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  paddingTop: '4px',
  '&:has(input[name="kind"][value="group"]:checked) [data-kind="account"]': { display: 'none' },
  '&:has(input[name="kind"][value="account"]:checked) [data-kind="group"]': { display: 'none' },
})

const choiceStyle = css({ alignSelf: 'flex-start' })

/*
 * The field's lines are the row's tracks (subgrid), one each for the label, the input, the error
 * when there is one and the hint, so _Přidat_ stays level with the input whatever stands under it.
 * The row's gap is the field's own 6 px: a subgrid with another gap pads its tracks, and the button
 * would sit lower than the input.
 */
const rowStyle = css({
  columnGap: '8px',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 380px) auto',
  rowGap: '6px',
})

const fieldStyle = css({
  display: 'grid',
  gridRow: 'span 3',
  gridTemplateRows: 'subgrid',
  '&:has([data-field-error])': { gridRow: 'span 4' },
})

const buttonStyle = css({ alignSelf: 'end', gridColumn: 2, gridRow: 2 })

/**
 * The design system's adding under an access list: _Účet_ or _Skupinu_, the address and
 * _Přidat_, without a dialog, since adding takes nothing away.
 *
 * It loads a whole page (`data-rmx-document`): within the page, the client runtime would keep what
 * was typed after an address was added, where the list empties the field, and `autofocus` on a
 * refused field only takes effect when a document loads.
 */
export function AccessAddForm(handle: Handle<AccessAddFormProps>) {
  return () => {
    let { action, accountHint, domain, error, kind = 'account', value = '' } = handle.props

    return (
      <form action={action} data-rmx-document method="post" mix={formStyle} noValidate>
        <CsrfField />
        <SegmentedChoice aria-label="Co přidat" mix={choiceStyle}>
          <SegmentedChoiceOption checked={kind === 'account'} name="kind" value="account">
            Účet
          </SegmentedChoiceOption>
          <SegmentedChoiceOption checked={kind === 'group'} name="kind" value="group">
            Skupinu
          </SegmentedChoiceOption>
        </SegmentedChoice>
        <div mix={rowStyle}>
          <Field
            error={error}
            hint={
              <>
                <span data-kind="account">{accountHint}</span>
                <span data-kind="group">Skupina Google na doméně {domain}.</span>
              </>
            }
            mix={fieldStyle}
          >
            <FieldLabel>
              <span data-kind="account">Adresa účtu</span>
              <span data-kind="group">Adresa skupiny</span>
            </FieldLabel>
            <FieldInput
              autocapitalize="none"
              autocomplete="off"
              autocorrect="off"
              // A refused address gets the focus back, so it is the next thing typed into.
              autofocus={error === undefined ? undefined : true}
              name="email"
              placeholder={`jmeno@${domain}`}
              spellcheck={false}
              type="email"
              value={value}
            />
          </Field>
          <div mix={buttonStyle}>
            <Button type="submit" variant="outline">
              Přidat
            </Button>
          </div>
        </div>
      </form>
    )
  }
}

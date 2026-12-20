import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { fieldHintStyle } from '../field-note-style.ts'

export type SharedHintProps = Omit<Props<'div'>, 'class'> & {
  /** The line under the fields, which describes each of them. */
  hint: RemixNode
}

export type SharedHintContext = { hintId: string }

/* 8 px between the fields and their hint, nearer than the form's next field. */
const sharedHintStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/**
 * Fields that share one hint, written once under all of them (Žádosti's `10a`: the name and the
 * surname). Every `Field` inside names the hint in its description. Not a `fieldset`: the fields
 * have no legend to name a group by. Its attributes reach the `<div>` as they are, a `mix`
 * included.
 */
export function SharedHint(handle: Handle<SharedHintProps, SharedHintContext>) {
  let hintId = `shared-hint-${handle.id}`
  handle.context.set({ hintId })

  return () => {
    let { children, hint, mix, ...attributes } = handle.props
    return (
      <div {...attributes} data-shared-hint="" mix={[sharedHintStyle, mix]}>
        {children}
        <span data-field-hint="" id={hintId} mix={fieldHintStyle}>
          {hint}
        </span>
      </div>
    )
  }
}

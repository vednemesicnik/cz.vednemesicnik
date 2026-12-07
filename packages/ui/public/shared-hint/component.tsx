import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { fieldHintStyle } from '../field-note-style.ts'

export type SharedHintProps = {
  children?: RemixNode
  /** The line under the fields, which describes each of them. */
  hint: RemixNode
}

export type SharedHintContext = { hintId: string }

/* 8 px between the fields and their hint, nearer than the form's next field. */
const sharedHintStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/**
 * Fields that share one hint, written once under all of them (Účty's `10a`: the name and the
 * surname). Every `Field` inside names the hint in its description. Not a `fieldset`: the fields
 * have no legend to name a group by.
 */
export function SharedHint(handle: Handle<SharedHintProps, SharedHintContext>) {
  let hintId = `shared-hint-${handle.id}`
  handle.context.set({ hintId })

  return () => (
    <div data-shared-hint="" mix={sharedHintStyle}>
      {handle.props.children}
      <span data-field-hint="" id={hintId} mix={fieldHintStyle}>
        {handle.props.hint}
      </span>
    </div>
  )
}

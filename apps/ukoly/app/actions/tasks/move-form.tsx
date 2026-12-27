import type { Handle, RemixNode } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button, type ButtonProps } from '@vednemesicnik/ui/public/button/component.tsx'

import { VERSION_FIELD } from './public/task-form-fields.ts'

export type MoveFormProps = Pick<ButtonProps, 'mix' | 'size' | 'variant'> & {
  action: string
  children?: RemixNode
  /** The page stays where it is scrolled to, for a move that leads back to it. */
  isScrollKept?: boolean
  /** The version of the task the page shows, for every move that depends on it. */
  version?: number
}

/** A move of a task sent at once: a form of one button. */
export function MoveForm(handle: Handle<MoveFormProps>) {
  return () => {
    let { action, children, isScrollKept, version, ...look } = handle.props
    return (
      <form
        action={action}
        data-rmx-reset-scroll={isScrollKept === true ? 'false' : undefined}
        method="post"
      >
        <CsrfField />
        {version === undefined ? null : (
          <input name={VERSION_FIELD} type="hidden" value={String(version)} />
        )}
        <Button {...look} type="submit">
          {children}
        </Button>
      </form>
    )
  }
}

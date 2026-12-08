/** Marks every toast, for the script that looks for one: its close button, the stack. */
export const TOAST_ATTRIBUTE = 'data-toast'

/** Marks a toast's action, which makes the toast take taps and moves its close button. */
export const TOAST_ACTION_ATTRIBUTE = 'data-toast-action'

/** Marks a toast's close button, where focus goes when the other of two toasts closes. */
export const TOAST_CLOSE_ATTRIBUTE = 'data-toast-close'

/**
 * Set on a toast the person closed (`11g`): the toast's own style hides it, and the issue
 * detail's checks look for it before their reload, so that the reload draws it closed again.
 */
export const TOAST_CLOSED_ATTRIBUTE = 'data-closed'

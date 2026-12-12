import type { Handle } from 'remix/component'

/** The honeypot's field: no person fills it, a bot that fills every field does. */
export const HONEYPOT_FIELD = 'fax'

/** The instant the form was drawn, signed (`@vednemesicnik/server-kit/form-stamp.server.ts`). */
export const STAMP_FIELD = 'drawnAt'

export type FormStampFieldsProps = {
  /** The stamp `signFormStamp()` made when the form was drawn. */
  drawnAt: string
}

/**
 * The honeypot of a public form, drawn inside it: the signed instant it was drawn and a field no
 * person fills. The server checks both with `isPersonsSend()` before it does anything.
 */
export function FormStampFields(handle: Handle<FormStampFieldsProps>) {
  return () => (
    <>
      <input name={STAMP_FIELD} type="hidden" value={handle.props.drawnAt} />
      {/* `hidden` keeps the field out of the layout, the accessibility tree, the tab order and
          autofill, so no person fills it; a bot that fills every field fills it too. */}
      <div hidden>
        <label>
          Fax
          <input autocomplete="off" name={HONEYPOT_FIELD} tabIndex={-1} type="text" />
        </label>
      </div>
    </>
  )
}

import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

export type SelectOnLoadProps = {
  /** The text field to focus and select, by its id. */
  targetId: string
}

/**
 * _Zadat jinou adresu_ (`17e`): the form comes back with the address focused and all of it
 * selected, so typing replaces it. `autofocus` focuses the field; only script selects its text.
 * Draws nothing.
 */
export const SelectOnLoad = clientEntry(
  import.meta.url,
  function SelectOnLoad(handle: Handle<SelectOnLoadProps>) {
    function select(): void {
      let field = document.getElementById(handle.props.targetId)
      if (!(field instanceof HTMLInputElement)) return
      field.focus()
      field.select()
    }

    return () => <span hidden mix={ref(select)} />
  },
)

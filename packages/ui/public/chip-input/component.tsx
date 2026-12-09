import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ChipInputProps = Omit<Props<'div'>, 'children' | 'class'> & {
  /** The option the keyboard stands on, by its `index`; `null` for none. */
  activeIndex?: number | null
  /** `ChipInputBox`, then `ChipInputListbox`. */
  children?: RemixNode
  /** Whether the suggestions are shown. */
  isOpen?: boolean
}

export type ChipInputContext = {
  activeIndex: number | null
  isOpen: boolean
  listboxId: string
  optionId: (index: number) => string
}

/* The design system's `.vdm-chipinput-wrap`: the frame the suggestions hang under. */
const wrapStyle = css({ position: 'relative' })

/**
 * The design system's `ChipInput` as an ARIA combobox: chips and a text box in one frame
 * (`ChipInputBox`, `ChipInputText`), and the suggestions under it (`ChipInputListbox` of
 * `ChipInputOption`s). The root holds whether they are shown and which one the keyboard stands
 * on; the ids that pair the text box with the list and its options are its own. The text box is
 * the control of the `Field` around it.
 */
export function ChipInput(handle: Handle<ChipInputProps, ChipInputContext>) {
  let listboxId = `chip-input-${handle.id}-listbox`

  return () => {
    let { activeIndex = null, children, isOpen = false, mix, ...attributes } = handle.props
    handle.context.set({
      activeIndex,
      isOpen,
      listboxId,
      optionId: (index) => `${listboxId}-${index}`,
    })
    return (
      <div {...attributes} data-chip-input="" mix={[wrapStyle, mix]}>
        {children}
      </div>
    )
  }
}

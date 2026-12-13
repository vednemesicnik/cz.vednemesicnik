import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'

export type FillByCalendarProps = {
  /** The choice to make at each date the calendar knows: the radio's `name` and its `value`. */
  choices: { name: string; value: string }[]
  label: string
}

/* Filling the form is the browser's work, so without JavaScript there is nothing to press. */
const buttonStyle = css({ '@media (scripting: none)': { display: 'none' } })

/**
 * _Vyplnit podle kalendáře_ (`13a`): makes the voter's choices by their own calendar, in place of
 * any made before, and sends nothing. A date the calendar does not know keeps its choice.
 */
export const FillByCalendar = clientEntry(
  import.meta.url,
  function FillByCalendar(handle: Handle<FillByCalendarProps>) {
    function fill(): void {
      for (let { name, value } of handle.props.choices) {
        for (let choice of document.getElementsByName(name)) {
          /* A click, as a person makes it: it raises the `change` that unlocks _Uložit změnu_. */
          if (choice instanceof HTMLInputElement && choice.value === value) choice.click()
        }
      }
    }

    return () => (
      <Button mix={[buttonStyle, on('click', fill)]} size="sm" variant="outline">
        {handle.props.label}
      </Button>
    )
  },
)

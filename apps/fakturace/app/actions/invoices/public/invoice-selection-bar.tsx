import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { SelectionBar } from '@vednemesicnik/ui/public/selection-bar/component.tsx'
import { SelectionBarClear } from '@vednemesicnik/ui/public/selection-bar-clear/component.tsx'
import { SelectionBarCount } from '@vednemesicnik/ui/public/selection-bar-count/component.tsx'
import { SelectionBarSeparator } from '@vednemesicnik/ui/public/selection-bar-separator/component.tsx'
import { SelectionBarSum } from '@vednemesicnik/ui/public/selection-bar-sum/component.tsx'
import { SelectionStatus } from '@vednemesicnik/ui/public/selection-status/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { clientEntry, type Handle } from 'remix/component'

import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { invoicesPicked } from '../../../ui/public/plurals.ts'
import { OWED_ATTRIBUTE, SELECTED_FIELD } from './selected-field.ts'

type Picked = { count: number; owed: number }

const NOTHING: Picked = { count: 0, owed: 0 }

/**
 * The bar of the invoices picked in the list, with how many they are and what is owed on them, and
 * the focus back on the list once they are unpicked. Without a script it names them only: the bar
 * itself, its action and _Zrušit výběr_ work all the same.
 */
export const InvoiceSelectionBar = clientEntry(
  import.meta.url,
  function InvoiceSelectionBar(handle: Handle<{ formId: string }>) {
    let picked = NOTHING

    if (typeof document !== 'undefined') {
      let { signal } = handle
      document.addEventListener(
        'change',
        (event) => {
          if (event.target instanceof HTMLInputElement && event.target.name === SELECTED_FIELD) {
            read()
          }
        },
        { signal },
      )
      document.addEventListener(
        'reset',
        (event) => {
          if ((event.target as Element).id !== handle.props.formId) return
          let [first] = pickedBoxes()
          /* The boxes are unpicked only after the event. */
          queueMicrotask(() => {
            first?.focus()
            read()
          })
        },
        { signal },
      )
    }

    function pickedBoxes(): HTMLInputElement[] {
      let form = document.getElementById(handle.props.formId)
      if (!(form instanceof HTMLFormElement)) return []
      return Array.from(form.elements).filter(
        (field): field is HTMLInputElement =>
          field instanceof HTMLInputElement && field.name === SELECTED_FIELD && field.checked,
      )
    }

    function read(): void {
      let boxes = pickedBoxes()
      let owed = boxes.reduce((sum, box) => sum + Number(box.getAttribute(OWED_ATTRIBUTE)), 0)
      if (boxes.length === picked.count && owed === picked.owed) return
      picked = { count: boxes.length, owed }
      handle.update()
    }

    return () => {
      /* Drawn again after a page change, the list may hold other rows, or the browser its ticks. */
      if (typeof document !== 'undefined') handle.queueTask(read)
      let { count, owed } = picked
      let text = invoicesPicked(count)
      return (
        <>
          <SelectionStatus>{count === 0 ? '' : text}</SelectionStatus>
          <SelectionBar>
            <SelectionBarCount>{count === 0 ? 'Vybrané faktury' : text}</SelectionBarCount>
            {count === 0 ? null : (
              <SelectionBarSum>{tied`Zbývá zaplatit ${formatAmountWithCurrency(owed)}`}</SelectionBarSum>
            )}
            <SelectionBarSeparator />
            <Button size="sm" type="submit" variant="outline">
              Zapsat platbu…
            </Button>
            <SelectionBarClear />
          </SelectionBar>
        </>
      )
    }
  },
)

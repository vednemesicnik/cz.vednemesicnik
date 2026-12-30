import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { RepeatedFieldsLimit } from '@vednemesicnik/ui/public/repeated-fields-limit/component.tsx'
import { RepeatedRowFact } from '@vednemesicnik/ui/public/repeated-row-fact/component.tsx'
import { RepeatedRowRemove } from '@vednemesicnik/ui/public/repeated-row-remove/component.tsx'
import { RepeatedRow } from '@vednemesicnik/ui/public/repeated-row/component.tsx'
import { RepeatedRowsColumns } from '@vednemesicnik/ui/public/repeated-rows-columns/component.tsx'
import { RepeatedRowsGrid } from '@vednemesicnik/ui/public/repeated-rows-grid/component.tsx'
import { RepeatedRows } from '@vednemesicnik/ui/public/repeated-rows/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { clientEntry, on } from 'remix/component'

import { MAX_UNITS, NO_UNIT_LABEL } from '../../../../domain/public/units.ts'
import { watchRedraw } from '../../../../ui/public/server-redraw.ts'

export type UnitRowsProps = {
  /** Why a row was refused, by its place in `rows`. */
  errors: Record<number, string>
  /** The name of every row's field. */
  name: string
  /** The rows the form is drawn with; one empty row when there are none. */
  rows: string[]
}

type Row = { error?: string; key: number; unit: string }

/**
 * The units, a row for each (`9k`). Above them stands the choice of no unit, which the invoice form
 * always offers and nobody takes out. The only row stays, since the list may not be empty.
 *
 * Before the runtime the rows the page was drawn with are an ordinary form, where an emptied row is
 * a removed one.
 */
export const UnitRows = clientEntry(
  import.meta.url,
  function UnitRows(handle: Handle<UnitRowsProps>) {
    let nextKey = 0
    let rows = drawnRows()
    let focusedKey = rows.find(({ error }) => error !== undefined)?.key
    let isRedrawn = watchRedraw(handle.props.rows)

    /** The server's rows under new keys, so no input keeps what an older drawing had in it. */
    function drawnRows(): Row[] {
      let { errors, rows: drawn } = handle.props
      return (drawn.length === 0 ? [''] : drawn).map((unit, index) => ({
        error: errors[index],
        key: nextKey++,
        unit,
      }))
    }

    function focus(key: number | undefined): void {
      handle.queueTask(() => document.getElementById(`unit-${key}`)?.focus())
    }

    function add(): void {
      rows = [...rows, { key: nextKey++, unit: '' }]
      handle.update()
      focus(rows.at(-1)?.key)
    }

    function remove(key: number): void {
      let index = rows.findIndex((row) => row.key === key)
      rows = rows.filter((row) => row.key !== key)
      handle.update()
      focus(rows[Math.min(index, rows.length - 1)]?.key)
    }

    return () => {
      if (isRedrawn(handle.props.rows)) {
        rows = drawnRows()
        focusedKey = rows.find(({ error }) => error !== undefined)?.key
      }

      return (
        <RepeatedRows needsScript>
          <RepeatedRowsGrid columns="minmax(0, 12rem)" narrowColumns="minmax(0, 1fr)">
            <RepeatedRowsColumns>
              <span>Zkratka</span>
            </RepeatedRowsColumns>
            <RepeatedRow>
              <RepeatedRowFact>
                <span>{tied`${NO_UNIT_LABEL} bez jednotky`}</span>
              </RepeatedRowFact>
            </RepeatedRow>
            {rows.map((row, index) => (
              <RepeatedRow key={row.key}>
                <Field error={row.error} id={`unit-${row.key}`}>
                  <FieldInput
                    aria-label={`Zkratka ${index + 1}. jednotky`}
                    autocomplete="off"
                    autofocus={row.key === focusedKey || undefined}
                    defaultValue={row.unit}
                    name={handle.props.name}
                    type="text"
                  />
                </Field>
                {rows.length === 1 ? null : (
                  <RepeatedRowRemove
                    label={`Odebrat ${index + 1}. jednotku`}
                    mix={on('click', () => remove(row.key))}
                  />
                )}
              </RepeatedRow>
            ))}
          </RepeatedRowsGrid>
          <RepeatedFieldsLimit>
            {tied`Na dokladu se vytiskne zkratka přesně tak, jak ji zadáte. Odebranou jednotku už u nové položky nevyberete. Na fakturách, včetně konceptů, i v pravidlech opakování zůstane tam, kde už je.`}
          </RepeatedFieldsLimit>
          {rows.length < MAX_UNITS ? (
            <Button mix={on('click', add)} size="sm" variant="outline">
              Přidat jednotku
            </Button>
          ) : null}
        </RepeatedRows>
      )
    }
  },
)

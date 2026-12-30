import { FormDialog } from '@vednemesicnik/ui/form-dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { IssuerLabel } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'

export const ISSUER_LABEL_FIELD = 'label'

const LABELS: readonly IssuerLabel[] = ['Vystavil', 'Vystavila']

/** The word before the person's name on a document, each choice written as it will print (`9i`). */
export function IssuerLabelDialog(
  handle: Handle<{ current: IssuerLabel; /** The person's. */ name: string }>,
) {
  return () => {
    let { current, name } = handle.props
    return (
      <FormDialog action={routes.signature.saveIssuerLabel.href()}>
        <DialogTitle>{tied`Jak se na dokladu podepisujete`}</DialogTitle>
        <DialogBody>
          <FieldGroup>
            <FieldGroupLegend>{tied`Co má stát na dokladu?`}</FieldGroupLegend>
            <RadioRowGroup>
              {LABELS.map((label) => (
                <RadioRow
                  autofocus={label === current || undefined}
                  checked={label === current}
                  name={ISSUER_LABEL_FIELD}
                  value={label}
                >
                  {`${label}: ${name}`}
                </RadioRow>
              ))}
            </RadioRowGroup>
          </FieldGroup>
        </DialogBody>
        <DialogActions>
          <PendingSubmit
            cancel={{ hasFocus: false, href: routes.signature.index.href(), label: 'Zpět' }}
            label="Uložit"
            pendingLabel="Ukládá se…"
            size="sm"
          />
        </DialogActions>
      </FormDialog>
    )
  }
}

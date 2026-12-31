import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { RadioTile } from '@vednemesicnik/ui/public/radio-tile/component.tsx'
import { RadioTileGroup } from '@vednemesicnik/ui/public/radio-tile-group/component.tsx'
import type { Handle } from 'remix/component'

import { PAYMENT_METHODS, paymentMethodLabel } from '../../../domain/invoice.ts'

/**
 * How the money came. The field is never called `method`, which would hide the form's own property
 * that the runtime reads when it sends the form.
 */
export function PaymentMethodField(handle: Handle<{ chosen: string }>) {
  return () => (
    <FieldGroup>
      <FieldGroupLegend>Způsob platby</FieldGroupLegend>
      <RadioTileGroup>
        {PAYMENT_METHODS.map((method) => (
          <RadioTile
            checked={method === handle.props.chosen}
            key={method}
            name="paymentMethod"
            value={method}
          >
            {paymentMethodLabel(method)}
          </RadioTile>
        ))}
      </RadioTileGroup>
    </FieldGroup>
  )
}

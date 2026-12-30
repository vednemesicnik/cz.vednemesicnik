import { SettingsChangeLine } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { sectionMove } from '../../../domain/section-order.ts'

export type SectionOrderLineProps = {
  /** The order as it was recorded, as `oldValue` is. */
  newValue: string
  oldValue: string
}

function place(position: number): string {
  return `${position}.${NBSP}místo`
}

/** One move in the order of the sections: what moved, not the whole order before and after. */
export function SectionOrderLine(handle: Handle<SectionOrderLineProps>) {
  return () => {
    let { newValue, oldValue } = handle.props
    let move = sectionMove(oldValue, newValue)
    if (move.kind === 'moved') {
      return (
        <SettingsChangeLine
          field={{ gender: 'neuter', noun: `pořadí sekce ${move.name}` }}
          newValue={place(move.to)}
          oldValue={place(move.from)}
        />
      )
    }
    let separator = move.names.some((name) => name.includes(',')) ? '; ' : ', '
    return (
      <SettingsChangeLine
        field={{ gender: 'neuter', noun: 'pořadí sekcí' }}
        newValue={move.names.toReversed().join(separator)}
        oldValue={move.names.join(separator)}
      />
    )
  }
}

import { DetailRowActions } from '@vednemesicnik/ui/public/detail-row-actions/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowText } from '@vednemesicnik/ui/public/detail-row-text/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import type { Handle, RemixNode } from 'remix/component'

export type SettingRowProps = {
  /** The value; `null` while it is missing. */
  children?: RemixNode
  /** The value's dialog. */
  href: string
  label: string
  /** What stands in place of a missing value, in the label's gender: _Zatím žádný._ */
  missing?: string
  /** A sentence about the value. */
  note?: string
  /** What the action is about, in the accusative: _adresu spolku_. */
  thing: string
}

/** One value of the association's with the way to its dialog (`9a`). */
export function SettingRow(handle: Handle<SettingRowProps>) {
  return () => {
    let { children, href, label, missing, note, thing } = handle.props
    let isMissing = children === null

    return (
      <DetailRow>
        <DetailRowLabel>{label}</DetailRowLabel>
        <DetailRowValue>
          {isMissing ? <span>{missing}</span> : children}
          {note === undefined ? null : <DetailRowText>{note}</DetailRowText>}
        </DetailRowValue>
        <DetailRowActions>
          <SettingsAction href={href} thing={thing} variant={isMissing ? 'outline' : 'ghost'}>
            {isMissing ? 'Nastavit' : 'Změnit'}
          </SettingsAction>
        </DetailRowActions>
      </DetailRow>
    )
  }
}

/** A text as a row's value, `null` for an empty one. */
export function textValue(text: string): RemixNode {
  return text === '' ? null : <span>{text}</span>
}

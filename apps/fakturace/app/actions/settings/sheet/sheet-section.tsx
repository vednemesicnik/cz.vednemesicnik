import { formatDateTime } from '@vednemesicnik/server-kit/prague-time.ts'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

export type SheetSectionProps = {
  /** When the sheet last agreed with the books; `null` before the first time. */
  exportedAt: Temporal.Instant | null
  /** `null` while the deployment names no sheet. */
  sheetHref: string | null
}

/**
 * _Tabulka pro účetní_ (`9a`): where it is, and until when it holds everything. Why it is not
 * written any more, _Úlohy na pozadí_ say.
 */
export function SheetSection(handle: Handle<SheetSectionProps>) {
  return () => {
    let { exportedAt, sheetHref } = handle.props
    return (
      <DetailSection titleId="sheet-title">
        <DetailSectionTitle>{tied`Tabulka pro účetní`}</DetailSectionTitle>
        <AccessLead>{tied`Fakturace do tabulky zapisuje. Změny z tabulky nepřebírá.`}</AccessLead>
        <DetailRows>
          <DetailRow>
            <DetailRowLabel>Tabulka</DetailRowLabel>
            <DetailRowValue>
              {sheetHref === null ? (
                <span>{tied`Zatím žádná.`}</span>
              ) : (
                <span>
                  <Link href={sheetHref} rel="noreferrer" target="_blank">
                    {tied`Otevřít tabulku`}
                    <NewTabMark />
                  </Link>
                </span>
              )}
            </DetailRowValue>
          </DetailRow>
          <DetailRow>
            <DetailRowLabel>{tied`Aktuální k`}</DetailRowLabel>
            <DetailRowValue>
              <span>
                {exportedAt === null ? tied`Zatím neověřeno.` : formatDateTime(exportedAt)}
              </span>
            </DetailRowValue>
          </DetailRow>
        </DetailRows>
      </DetailSection>
    )
  }
}

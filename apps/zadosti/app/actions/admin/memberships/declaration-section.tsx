import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { FileRow } from '@vednemesicnik/ui/public/file-row/component.tsx'
import { fileSize } from '@vednemesicnik/ui/public/file-size.ts'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PaperPhoto } from '@vednemesicnik/ui/public/paper-photo/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { StoredScan } from '../../../data/memberships.server.ts'
import type { ScanType } from '../../../domain/declaration-scan.ts'
import { routes } from '../../../routes.ts'
import { boxStyle } from '../../../ui/request-detail-style.ts'

export type DeclarationSectionProps = {
  /** Whether the applicant was under 18 on the day of sending, so a guardian had to sign too. */
  isMinor: boolean
  requestId: string
  scan: StoredScan
}

const TYPE_NAMES: Record<ScanType, string> = {
  'application/pdf': 'Dokument PDF',
  'image/jpeg': 'Obrázek JPEG',
  'image/png': 'Obrázek PNG',
}

/* `.box.pad` in `23-Prihlasky-spolek.dc.html`. */
const sectionStyle = css({ gap: '14px', padding: '16px 20px 20px' })

const headingStyle = css({ fontSize: '16px', fontWeight: 600, lineHeight: 1.4, margin: 0 })

const textStyle = css({ fontSize: '14px', lineHeight: 1.55, margin: 0, textWrap: 'pretty' })

/**
 * The signed declaration (`23b`): what to check, the file and, for a photo, the photo itself. A PDF
 * is only opened, since a phone would show its first page alone or nothing (`23c`).
 */
export function DeclarationSection(handle: Handle<DeclarationSectionProps>) {
  return () => {
    let { isMinor, requestId, scan } = handle.props
    let href = routes.admin.memberships.scan.href({ id: requestId })
    return (
      <section aria-labelledby="declaration-heading" mix={[boxStyle, sectionStyle]}>
        <h2 id="declaration-heading" mix={headingStyle}>
          Prohlášení
        </h2>
        <p mix={textStyle}>
          {tied`Porovnejte údaje v prohlášení s údaji výše a ověřte, že ho žadatel podepsal.`}
          {isMinor ? (
            <>
              {' '}
              <strong>{tied`Ověřte i podpis zákonného zástupce.`}</strong>
              {tied` Žadateli v den odeslání ještě nebylo 18 let.`}
            </>
          ) : null}
        </p>
        <FileRow isRecord meta={fileSize(scan.size)} name={tied`${TYPE_NAMES[scan.type]}`}>
          <ButtonLink href={href} rel="noopener" size="sm" target="_blank" variant="outline">
            {tied`Otevřít prohlášení`}
            <NewTabMark />
          </ButtonLink>
        </FileRow>
        {scan.type === 'application/pdf' ? null : (
          <PaperPhoto
            alt={tied`Náhled prohlášení`}
            failText={tied`Zkuste prohlášení otevřít tlačítkem „Otevřít prohlášení“. Náhled se nepodařilo načíst.`}
            href={href}
            label={tied`Otevřít prohlášení (otevře se v nové záložce)`}
          />
        )}
      </section>
    )
  }
}

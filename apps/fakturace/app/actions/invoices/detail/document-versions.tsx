import type { Handle } from 'remix/component'
import { css, Fragment } from 'remix/component'

import { compareByNewestVersion } from '../../../domain/document-version.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { DetailCardTitle } from '../../../ui/detail-card-title/component.tsx'
import { DetailCard } from '../../../ui/detail-card/component.tsx'
import { Divider } from '../../../ui/public/divider/component.tsx'
import { VersionRow } from './version-row.tsx'

const versionsLeadStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '0 0 13px',
  maxWidth: '78ch',
})

/* No `gap`: the space between two rows is the `Divider`'s, and `Navigace a hlášky → Oddělovač` wants
   that number in one place, never both. */
const versionsListStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/**
 * Every version this document has had, and which of them the app can still hand over.
 *
 * Drive keeps one file per document and overwrites it, so the bytes of an older version are gone
 * while its data are not. `5c` therefore splits the row's offer in two, and the split is the
 * message: **the current version has a file, so it offers *Stáhnout PDF*; an older one has data
 * nobody else holds, so it offers *Zobrazit*.** The current row has no *Zobrazit* — its data are
 * the screen this card sits on.
 *
 * **Two versions or none of it.** A list of one would say there is something to compare on a
 * document nothing has happened to since it was issued; that document's single PDF is handed
 * over by *Stáhnout PDF* in *Další akce*.
 */
export function DocumentVersions(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { invoice } = handle.props
    let versions = [...invoice.versions].sort(compareByNewestVersion)
    if (versions.length < 2) return null

    return (
      <DetailCard>
        <DetailCardTitle>Verze</DetailCardTitle>
        {/*
          Two sentences about the world, and the rule that keeps a third from growing: a
          component may not explain its own behaviour in text (`Navigace a hlášky → Popover`). The line
          is drawn at the subject of a sentence, not its motive — *Stáhnout jde jen aktuální PDF*
          is about the stock of files and may stay, even though it is written here so that nobody
          hunts for a button an older row does not have. A sentence whose subject is the card
          ("what this card does not offer") may not.
        */}
        <p mix={versionsLeadStyle}>
          Starší verze se zobrazí z údajů uložených v době, kdy vznikla. Stáhnout jde jen aktuální
          PDF.
        </p>
        <div mix={versionsListStyle}>
          {versions.map((documentVersion, index) => (
            <Fragment key={documentVersion.id}>
              {index === 0 ? null : <Divider />}
              <VersionRow
                documentVersion={documentVersion}
                invoice={invoice}
                supersededBy={versions[index - 1] ?? null}
              />
            </Fragment>
          ))}
        </div>
      </DetailCard>
    )
  }
}

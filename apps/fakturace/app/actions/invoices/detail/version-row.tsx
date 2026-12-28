import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { formatDate } from '../../../domain/dates.ts'
import type { DocumentVersion } from '../../../domain/document-version.ts'
import { describeChanges } from '../../../domain/invoice-diff.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { actionWord } from '../../../ui/action-word.ts'
import { formatFileSize } from '../../../ui/file-size.ts'
import { RING } from '../../../ui/public/focus.ts'
import { sendOfVersion } from './send-of-version.ts'
import { mutedStyle } from './styles.ts'
import { VersionData } from './version-data.tsx'

/* Label, what the version is, and the one thing that can be done with it — three columns, so
   the actions line up down the right whatever the middle says. */
const versionRowStyle = css({
  alignItems: 'center',
  columnGap: '12px',
  display: 'grid',
  gridTemplateColumns: '62px minmax(0, 1fr) auto',

  '@media (max-width: 640px)': { gridTemplateColumns: 'minmax(0, 1fr) auto', rowGap: '3px' },
})

const versionLabelStyle = css({ fontWeight: 600 })

const versionMetaStyle = css({ color: 'var(--color-ink-soft)', minWidth: 0 })

/* The pill from `status-chip.tsx`, copied rather than imported: `StatusChip` renders an
   `InvoiceState` and a version is not one — it is not a state of the document. `7l` gives it the
   green the paid tag wears. */
const currentTagStyle = css({
  background: 'var(--color-ok-fill)',
  border: '1px solid transparent',
  borderRadius: 'var(--radius-pill)',
  color: 'var(--color-ok-ink)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-2xs)',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

const versionFileStyle = css({
  alignItems: 'center',
  color: 'var(--color-ink-soft)',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  minWidth: 0,
})

/*
 * `Zobrazit` and `Skrýt` are the same control saying which way it goes next, which is why the
 * open state swaps the word rather than the row growing a second one. `<details>` decides it,
 * so the card keeps working with no script at all.
 *
 * It sits on the `<details>` and reaches down to the summary rather than being two styles on the
 * two elements: `css` gives every block a cascade layer of its own and a later layer beats an
 * earlier one whatever the specificity says, so a second block written to override this one
 * would win or lose by the order the page happened to emit the two in.
 */
const versionToggleStyle = css({
  /* `pointerEvents` is what makes the word the control rather than the row: on the current
     version the row is text and only *Stáhnout PDF* can be clicked, and an older row offers
     the same bargain in the same column. A `<summary>` is a click target whole, so the pointer
     is taken off it and handed back to the word alone — the keyboard is untouched, since focus
     and Enter never went through the pointer. */
  '& summary': { listStyle: 'none', pointerEvents: 'none' },
  '& summary::-webkit-details-marker': { display: 'none' },
  /* The area to aim at is the word's own padding, from `actionWord` — the row grows no target
     of its own and its hover stays unpainted, which is the design's *Nikdy*. */
  '& summary [data-toggle]': { cursor: 'pointer', pointerEvents: 'auto' },

  /* The keyboard lands on the `<summary>`, because that is what opens a `<details>` — moving
     the tab stop to the word would take Enter and Space with it and need a script to give them
     back. So the focus stays where it works and the **ring** goes where the control is: on the
     word, at `focus.ts`'s shape, and off the row that only carries it. */
  '& summary:focus-visible': { outline: 'none' },
  '& summary:focus-visible [data-toggle]': { outline: RING, outlineOffset: '2px' },

  '& [data-when="open"]': { display: 'none' },
  '&[open] [data-when="open"]': { display: 'inline' },
  '&[open] [data-when="closed"]': { display: 'none' },
})

/**
 * One version: what it is, and the one thing that can be done with it.
 *
 * `supersededBy` is the version that replaced this one — null on the current one. It decides
 * everything the row differs by, and it is the **next** version rather than the newest: with
 * four versions, version 1 was replaced by version 2, not by version 4. A chain read one step
 * at a time is a chain somebody can follow.
 */
export function VersionRow(
  handle: Handle<{
    documentVersion: DocumentVersion
    invoice: Invoice
    supersededBy: DocumentVersion | null
  }>,
) {
  return () => {
    let { documentVersion, invoice, supersededBy } = handle.props
    let sentOn = sendOfVersion(invoice, documentVersion.versionNumber)
    /* What this version differed in, against the one that replaced it — the same vocabulary
       the history uses for an edit, because it is the same question. Null when a save moved
       nothing on the document, which a re-send does. */
    let differences =
      supersededBy === null
        ? null
        : describeChanges(documentVersion.snapshot, supersededBy.snapshot)

    if (supersededBy === null) {
      return (
        <div mix={versionRowStyle}>
          <span mix={versionLabelStyle}>Verze {documentVersion.versionNumber}</span>
          <span mix={versionFileStyle}>
            <span mix={currentTagStyle}>aktuální</span>
            {documentVersion.fileName === null ? (
              'soubor bez zaznamenaného jména'
            ) : (
              <span class="num">
                {documentVersion.fileName}
                {documentVersion.sizeBytes === null
                  ? ''
                  : ` · ${formatFileSize(documentVersion.sizeBytes)}`}
              </span>
            )}
          </span>
          {/* `data-rmx-document`, because the route answers with the file itself and the client
              runtime intercepts a same-origin link to fetch a page. A PDF is not one, so the
              browser has to take this navigation or the row saves nothing. */}
          <a
            href={routes.invoices.document.href({ id: invoice.id })}
            mix={actionWord}
            data-rmx-document=""
          >
            Stáhnout PDF
          </a>
        </div>
      )
    }

    return (
      <details mix={versionToggleStyle}>
        <summary mix={versionRowStyle}>
          <span mix={[versionLabelStyle, mutedStyle]}>Verze {documentVersion.versionNumber}</span>
          <span mix={versionMetaStyle}>
            {sentOn === null
              ? `vystavena ${formatDate(documentVersion.createdAt.toPlainDate())}`
              : `odeslána ${formatDate(sentOn.toPlainDate())}`}{' '}
            · <span class="num">{formatAmountWithCurrency(documentVersion.snapshot.total)}</span>
            {differences === null ? '' : ` · ${differences}`}
          </span>
          {/* The row's one offer, in the column the current row keeps *Stáhnout PDF* in — and
              the only part of the row a pointer can reach. */}
          <span data-toggle mix={actionWord}>
            <span data-when="closed">Zobrazit</span>
            <span data-when="open">Skrýt</span>
          </span>
        </summary>
        <VersionData
          documentVersion={documentVersion}
          sentOn={sentOn}
          supersededBy={supersededBy}
        />
      </details>
    )
  }
}

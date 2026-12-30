import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Document } from '../../ui/document.tsx'
import { secondaryButton } from '../../ui/public/button.ts'
import { OldLook } from '../../ui/old-look/component.tsx'

/**
 * What stands in the new panel when the filed document cannot be handed over.
 *
 * *Otevřít PDF* opens a second panel, so the send screen never goes anywhere — which is
 * what makes this page different from every other failure in the app. `7k`'s deferred
 * banner exists because a download navigates the **same** panel away and there is nowhere
 * left to write; here there is somewhere, and it is empty. `9g` names the shape:
 *
 * > **Celá stránka** — pod hláškou žádná obrazovka není: prázdný panel otevřený odkazem
 * > *Otevřít PDF*. Nese větu, opakování akce a pokyn panel zavřít — a **žádnou navigaci do
 * > aplikace**, aby v druhém panelu nevznikla druhá kopie rozdělané práce.
 *
 * ## Why there is no way back into the app from here
 *
 * Because the way back is the other panel, and it still holds the half-written message. A
 * link to the invoice list would open a second copy of the app beside the first; somebody
 * would walk it to the same invoice, press *Odeslat e-mailem* again, and start typing into
 * an empty form while the written one sat one panel over. `Layout` is therefore not used —
 * it carries the sidebar, the wordmark and the breadcrumb, and every one of them is a door
 * this page must not have.
 *
 * The quiet last line is not politeness either: an empty panel showing an error reads as a
 * lost draft, and saying where the draft actually is costs one sentence.
 */

const pageStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  margin: '0 auto',
  maxWidth: '52ch',
  padding: '48px 32px',
})

const headingStyle = css({
  fontSize: 'var(--font-size-lg)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-lg)',
  margin: 0,
})

const messageStyle = css({
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
})

const asideStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,
})

const actionStyle = css({ display: 'flex' })

export type DocumentPanelErrorProps = {
  /** The document's own address, so *Zkusit znovu* asks for the same thing again. */
  href: string
  /** `null` on a draft, which has no number to name it by. */
  number: string | null
}

export function DocumentPanelError(handle: Handle<DocumentPanelErrorProps>) {
  return () => {
    let { href, number } = handle.props
    let what = number === null ? 'Koncept' : `Faktura ${number}`

    return (
      <Document title="Dokument se nepodařilo vydat">
        <OldLook>
          <main mix={pageStyle}>
            <h1 mix={headingStyle}>Dokument se nepodařilo vydat</h1>

            <p mix={messageStyle} role="alert">
              {what} je vystavená a její PDF u ní uložené je — jen teď není dostupné. Zkuste to za
              chvíli.
            </p>

            <div mix={actionStyle}>
              <a href={href} mix={secondaryButton}>
                Zkusit znovu
              </a>
            </div>

            <p mix={asideStyle}>
              Odesílací obrazovka zůstala otevřená v předchozím panelu — tenhle můžete zavřít.
            </p>
          </main>
        </OldLook>
      </Document>
    )
  }
}

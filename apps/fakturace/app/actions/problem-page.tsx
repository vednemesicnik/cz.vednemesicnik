import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../routes.ts'
import type { LayoutEditor } from '../ui/layout-editor.ts'
import { Layout } from '../ui/layout/component.tsx'
import { secondaryButton } from '../ui/public/button.ts'

/**
 * What the app says when a rule refused the thing that was asked.
 *
 * Not an error screen in the "something exploded" sense — nothing broke. A rule said no,
 * and the sentence it said no with is written for the person reading it, so the page's
 * whole job is to carry that sentence and offer a way onwards.
 *
 * ## Why it does not say what went wrong beyond the sentence
 *
 * Because the sentence already does. Every `RepositoryError` in this app names the thing
 * that cannot happen and, where there is one, the fix — *"Doplňte ji na jeho kartě, nebo
 * fakturu doručte jinak."* Adding a code, a stack or an apology on top would bury the
 * one line worth reading.
 *
 * ## Why "back" is a browser control and not a link
 *
 * The person came from somewhere with a form on it, and the browser restores what they
 * typed when they go back; a link would return them to an empty one. The link here goes
 * to the invoice list instead, which is where somebody who has given up wants to be.
 */

const cardStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-danger-solid)',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--color-danger-ink)',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  maxWidth: '620px',
  padding: '18px 20px',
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
  margin: '14px 0 0',
  maxWidth: '620px',
})

const actionsStyle = css({ display: 'flex', gap: '10px', marginTop: '18px' })

export type ProblemPageProps = {
  /** Whose panel stands beside it. */
  editor?: LayoutEditor
  /** The refusal, in the words the rule used. */
  message: string
}

export function ProblemPage(handle: Handle<ProblemPageProps>) {
  return () => (
    <Layout editor={handle.props.editor} heading="Tohle nešlo" title="Tohle nešlo">
      <div mix={cardStyle} role="alert">
        <p mix={messageStyle}>{handle.props.message}</p>
      </div>

      <p mix={asideStyle}>
        Nic se nezměnilo — akce se neprovedla. Zpátky na formulář vás vrátí tlačítko zpět v
        prohlížeči, kde zůstane i to, co jste napsali.
      </p>

      <div mix={actionsStyle}>
        <a href={routes.invoices.index.href()} mix={secondaryButton}>
          Faktury vydané
        </a>
      </div>
    </Layout>
  )
}

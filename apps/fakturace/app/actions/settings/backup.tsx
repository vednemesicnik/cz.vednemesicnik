import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { BackupStatus } from './backup-status.ts'
import { backupIsAlarming, backupSentence } from './backup-status.ts'
import { sectionColumnStyle } from './section-column.ts'

/**
 * Sdílení a záloha — what leaves the app.
 *
 * Nothing to press, and `9a` draws none: the backup is not something a person drives. It
 * runs on its own and the only thing anybody can do about it is notice that it has stopped,
 * so a button here would suggest the opposite — and a snapshot taken by hand would be one
 * more thing whose absence proves nothing.
 */

/* A field's label, because `9a` draws this block as a field: a name, the value under it, and
   the reason beneath that. There is nothing to type, which is the only difference. */
const labelStyle = css({
  color: 'var(--color-neutral-700)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '5px',
})

const sentenceStyle = css({
  color: 'var(--color-text)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 5px',
})

/* The same red a failed validation uses: this is the one readout that can be bad news. */
const alarmStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 5px',
})

const readoutStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '12px',
  marginBottom: '5px',
})

/*
 * The scannable half of the readout, beside the sentence that dates it.
 *
 * Only ever green, and only ever when the backup is fine. `9a` draws this one state and no
 * other, and the two that are not fine already have a red sentence of their own — a tag
 * repeating them would need Czech the design has not written.
 */
const okTagStyle = css({
  background: 'var(--color-ok-fill)',
  border: '1px solid var(--color-ok-line)',
  borderRadius: 'var(--radius-pill)',
  color: 'var(--color-ok-ink)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  letterSpacing: 'var(--tracking-normal)',
  lineHeight: 'var(--line-height-2xs)',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

/* The size a hint under a field takes, which is what this is. */
const noteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,
  maxWidth: '62ch',
})

export type BackupPageProps = {
  /** Read from Drive when the page is drawn; never stored here. */
  backup: BackupStatus
  editor?: LayoutEditor
  orgName: string
}

export function BackupPage(handle: Handle<BackupPageProps>) {
  return () => {
    let { backup, editor, orgName } = handle.props

    return (
      <Layout
        breadcrumbs={[
          { href: routes.settings.index.href(), label: 'Nastavení' },
          { label: 'Sdílení a záloha' },
        ]}
        editor={editor}
        heading="Sdílení a záloha"
        orgName={orgName}
        section="settings"
        subtitle="Co z aplikace odchází ven."
        title="Sdílení a záloha"
      >
        <div mix={sectionColumnStyle}>
          <span mix={labelStyle}>Záloha databáze</span>
          <div mix={readoutStyle}>
            <p mix={backupIsAlarming(backup) ? alarmStyle : sentenceStyle}>
              {backupSentence(backup)}
            </p>
            {backupIsAlarming(backup) ? null : <span mix={okTagStyle}>V pořádku</span>}
          </div>
          <p mix={noteStyle}>
            Kopie celé databáze se ukládá na Disk jednou denně, do složky, ze které tato aplikace
            neumí nic smazat.
          </p>
        </div>
      </Layout>
    )
  }
}

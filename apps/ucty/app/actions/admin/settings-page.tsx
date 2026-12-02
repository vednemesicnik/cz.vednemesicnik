import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/page-column.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Administrator } from '../../data/administrators.server.ts'
import { formatDate } from '../../domain/time.ts'
import type { SignedInAdministrator } from '../../middleware/auth.server.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'

export type SettingsPageProps = {
  administrator: SignedInAdministrator
  administrators: readonly Administrator[]
  noticeEmail: string
}

/* `20f`'s column and its boxes, `.det` and `.st` in `20-Sprava.dc.html`. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  maxInlineSize: '860px',
  width: '100%',
})

const titleStyle = css({ margin: 0 })

const boxStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
})

const boxHeadStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
  justifyContent: 'space-between',
  padding: '14px 20px',
  '& h2': { fontSize: '16px', fontWeight: 600, margin: 0 },
})

/* The label, the value and room for the row's button (#1189), as the drawing's three tracks; on
   a phone the label stands over the value. */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  fontSize: '14px',
  gap: '6px 20px',
  gridTemplateColumns: '200px minmax(0, 1fr) auto',
  padding: '12px 20px',
  '&:last-child': { borderBottom: 0 },
  '& > :first-child': { color: 'var(--text-secondary)' },
  [PHONE]: { gridTemplateColumns: 'minmax(0, 1fr) auto' },
})

const valueStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  overflowWrap: 'anywhere',
  [PHONE]: { gridColumn: '1' },
  '& small': { color: 'var(--text-secondary)', fontSize: '13px' },
})

type SettingsBoxContext = { titleId: string }

/** A box of `20f`, a region named by its `SettingsBoxTitle`. */
function SettingsBox(handle: Handle<{ children?: RemixNode }, SettingsBoxContext>) {
  let titleId = `settings-box-title-${handle.id}`
  handle.context.set({ titleId })

  return () => (
    <section aria-labelledby={titleId} mix={boxStyle}>
      {handle.props.children}
    </section>
  )
}

/** The box's head and the heading that names it. */
function SettingsBoxTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div mix={boxHeadStyle}>
      <h2 id={handle.context.get(SettingsBox).titleId}>{handle.props.children}</h2>
    </div>
  )
}

/** One line of a box: a `SettingsRowLabel` and a `SettingsRowValue`. */
function SettingsRow(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={rowStyle}>{handle.props.children}</div>
}

function SettingsRowLabel(handle: Handle<{ children?: RemixNode }>) {
  return () => <span>{handle.props.children}</span>
}

/** The value, with its `SettingsRowNote` under it. */
function SettingsRowValue(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={valueStyle}>{handle.props.children}</span>
}

function SettingsRowNote(handle: Handle<{ children?: RemixNode }>) {
  return () => <small>{handle.props.children}</small>
}

/**
 * Who added an administrator and when, under the address (`20f`), in the copywriter's words. The
 * app knows nobody's gender, so no verb guesses it.
 */
function addedNote(administrator: Administrator): string {
  if (administrator.addedBy === null) return tied`Nastaveno při spuštění aplikace`
  return tied`Přidáno ${formatDate(administrator.addedAt)} · ${administrator.addedBy}`
}

/**
 * `20f`, read only: who administers the app and where the notices go. Adding, removing and
 * changing are #1189, which waits on the design of what their buttons open; _Napojení_ joins with
 * the entry from other apps and the status API.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let { administrator, administrators, noticeEmail } = handle.props

    return (
      <Document title="Nastavení">
        <Layout active="settings" administrator={administrator} title="Nastavení">
          <div mix={columnStyle}>
            <h1 class="vdm-page-title" mix={titleStyle}>
              Nastavení
            </h1>
            <SettingsBox>
              <SettingsBoxTitle>Správci</SettingsBoxTitle>
              {administrators.map((listed) => (
                <SettingsRow key={listed.email}>
                  <SettingsRowLabel>
                    {listed.displayName ?? tied`Dosud bez přihlášení`}
                  </SettingsRowLabel>
                  <SettingsRowValue>
                    {listed.email}
                    <SettingsRowNote>{addedNote(listed)}</SettingsRowNote>
                  </SettingsRowValue>
                </SettingsRow>
              ))}
            </SettingsBox>
            <SettingsBox>
              <SettingsBoxTitle>{tied`Upozornění na žádosti`}</SettingsBoxTitle>
              <SettingsRow>
                <SettingsRowLabel>{tied`Adresa pro upozornění`}</SettingsRowLabel>
                <SettingsRowValue>
                  {noticeEmail}
                  <SettingsRowNote>
                    {tied`Sem chodí upozornění na nové ověřené žádosti a odpovědi žadatelů na e-maily o vyřízení.`}
                  </SettingsRowNote>
                </SettingsRowValue>
              </SettingsRow>
            </SettingsBox>
          </div>
        </Layout>
      </Document>
    )
  }
}

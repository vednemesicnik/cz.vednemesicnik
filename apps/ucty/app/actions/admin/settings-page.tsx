import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { SignedInAdministrator } from '../../middleware/auth.server.ts'
import { DETAIL_COLUMN } from '../../ui/detail-column.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'

export type SettingsPageProps = {
  /** The signed-in administrator, for the page's frame. */
  administrator: SignedInAdministrator
  /** `ADMIN_EMAIL`: the administrator and the notice address. */
  adminEmail: string
  /** The requests waiting, for the panel. */
  waiting: number
}

/* `20f`'s column and its boxes, `.det` and `.st` in `20-Sprava.dc.html`. */
const columnStyle = css(DETAIL_COLUMN)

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
})

/* The label and the value, as the drawing's two tracks; on a phone the label stands over the
   value. */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  fontSize: '14px',
  gap: '6px 20px',
  gridTemplateColumns: '200px minmax(0, 1fr)',
  padding: '12px 20px',
  '&:last-child': { borderBottom: 0 },
  '& > :first-child': { color: 'var(--text-secondary)' },
  [PHONE]: { gridTemplateColumns: 'minmax(0, 1fr)' },
})

const valueStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  overflowWrap: 'anywhere',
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
      <DetailSectionTitle id={handle.context.get(SettingsBox).titleId}>
        {handle.props.children}
      </DetailSectionTitle>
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

/** Breaks a long address before the `@` first, as `20f` asks; one span, one flex item. */
function Address(handle: Handle<{ email: string }>) {
  return () => {
    let { email } = handle.props
    let at = email.indexOf('@')
    return at === -1 ? (
      <span>{email}</span>
    ) : (
      <span>
        {email.slice(0, at)}
        <wbr />@{email.slice(at + 1)}
      </span>
    )
  }
}

/**
 * `20f`, read only: who administers the app and where the notices go, both `ADMIN_EMAIL`, which
 * only a deploy changes and the page never names. _Napojení_ joins with the entry from other apps
 * and the status API.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let { administrator, adminEmail, waiting } = handle.props

    return (
      <Document title="Nastavení">
        <Layout active="settings" administrator={administrator} title="Nastavení" waiting={waiting}>
          <div mix={columnStyle}>
            <PageTitle>Nastavení</PageTitle>
            <SettingsBox>
              <SettingsBoxTitle>{tied`Přístup do správy`}</SettingsBoxTitle>
              <SettingsRow>
                <SettingsRowLabel>Správce</SettingsRowLabel>
                <SettingsRowValue>
                  <Address email={adminEmail} />
                  <SettingsRowNote>{tied`Přístup do správy má jen tento účet.`}</SettingsRowNote>
                </SettingsRowValue>
              </SettingsRow>
            </SettingsBox>
            <SettingsBox>
              <SettingsBoxTitle>{tied`Upozornění na žádosti`}</SettingsBoxTitle>
              <SettingsRow>
                <SettingsRowLabel>{tied`Adresa pro upozornění`}</SettingsRowLabel>
                <SettingsRowValue>
                  <Address email={adminEmail} />
                  <SettingsRowNote>
                    {tied`Sem chodí upozornění na nové ověřené žádosti a odpovědi žadatelů na e-maily o vyřízení.`}
                  </SettingsRowNote>
                  <SettingsRowNote>{tied`Vždy se používá adresa správce.`}</SettingsRowNote>
                </SettingsRowValue>
              </SettingsRow>
            </SettingsBox>
          </div>
        </Layout>
      </Document>
    )
  }
}

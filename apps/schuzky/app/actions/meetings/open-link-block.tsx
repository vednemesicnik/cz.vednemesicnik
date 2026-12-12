import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ChangeTint } from '@vednemesicnik/ui/public/change-tint/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { ShareButton } from '@vednemesicnik/ui/public/share-button/component.tsx'
import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import { calendarDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'

export type OpenLinkBlockProps = {
  /** When the link that holds was made. */
  createdAt: Temporal.Instant
  /** Just created, turned on or issued: tinted with focus on _Kopírovat_ until the next load. */
  isFresh: boolean
  /** Everybody who joined through any open link of the meeting (`17b`, `17h`). */
  joined: number
  meetingKey: string
  meetingTitle: string
  /** The link, absolute. */
  url: string
}

/** `přes odkaz se přidali 3 lidé`, with `17b`'s forms of the count, the number kept with its noun. */
export function joinedText(joined: number): string {
  if (joined === 0) return 'zatím se přes něj nikdo nepřidal'
  if (joined === 1) return `přes odkaz se přidal 1${NBSP}člověk`
  if (joined <= 4) return `přes odkaz se přidali ${joined}${NBSP}lidé`
  return `přes odkaz se přidalo ${joined}${NBSP}lidí`
}

/** What the system's share sheet prefills (`17b`). */
export function shareText(title: string, url: string): string {
  return `Hlasujte o termínu schůzky „${title}“: ${url}`
}

/* `17b`'s block: a frame on the card, the accent's frame while tinted. The card's background
   gives way to `ChangeTint`'s, which a later layer would otherwise cover. */
const boxStyle = css({
  '&:not([data-changed])': { backgroundColor: 'var(--card-bg)' },
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  padding: '16px 20px',
  '&[data-changed]': { borderColor: 'var(--border-accent)' },
  [PHONE]: { padding: '16px' },
})

const headStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '4px 12px',
})

const titleStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
})

const metaStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
})

const textStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
  textWrap: 'pretty',
})

const rowStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

/**
 * The open link on the meeting's page, for its organiser (`17b`): under the meeting's details,
 * above the own vote, only while a link holds. The address whole, to copy at any time and on a
 * phone to share, and the two ways to take it away, each through its dialog.
 */
export function OpenLinkBlock(handle: Handle<OpenLinkBlockProps>) {
  return () => {
    let { createdAt, isFresh, joined, meetingKey, meetingTitle, url } = handle.props
    return (
      <ChangeTint
        aria-labelledby="open-link-title"
        isChanged={isFresh}
        mix={boxStyle}
        role="region"
      >
        <div mix={headStyle}>
          <h2 id="open-link-title" mix={titleStyle}>
            Otevřený odkaz
          </h2>
          <span mix={metaStyle}>
            {tied`zapnutý od ${calendarDate(createdAt)} · ${joinedText(joined)}`}
          </span>
        </div>
        <p mix={textStyle}>
          {tied`Bez přihlášení lidé vyplní jméno a e-mail a u každého termínu uvedou, zda mohou. Hlas se zaznamená, až otevřou odkaz z e-mailu.`}
        </p>
        <div mix={rowStyle}>
          <CopyButton
            isCode
            isFocused={isFresh}
            shown={url.replace(/^https?:\/\//, '')}
            value={url}
          />
          <ShareButton label="Sdílet" text={shareText(meetingTitle, url)} />
        </div>
        <div mix={rowStyle}>
          <ButtonLink
            data-rmx-document
            href={routes.meetings.askSharedNew.href({ key: meetingKey })}
            size="sm"
            variant="outline"
          >
            Vydat nový odkaz
          </ButtonLink>
          <ButtonLink
            data-rmx-document
            href={routes.meetings.askSharedOff.href({ key: meetingKey })}
            size="sm"
            tone="danger"
            variant="ghost"
          >
            Vypnout odkaz
          </ButtonLink>
        </div>
      </ChangeTint>
    )
  }
}

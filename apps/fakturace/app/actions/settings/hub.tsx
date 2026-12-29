import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { focusRing } from '../../ui/public/focus.ts'
import { days, units } from '../../ui/public/plurals.ts'
import type { BackupStatus } from './backup-status.ts'
import { backupIsAlarming, backupTag } from './backup-status.ts'

/**
 * The rozcestník — six sections, and what each of them currently holds.
 *
 * ## Why the extra click is worth paying for
 *
 * A redirect onto the first section would be cheaper and `9a` rejects it: the panel item
 * would point at an address that never lights up, and *Nastavení / …* would have a first
 * crumb that opens nothing. But the real answer is that this is the only place settings are
 * visible whole. The tags are the point, not decoration — somebody who came to fix an
 * e-mail template still passes the one that says whether the backup is running, which is
 * the entire reason the backup is in Nastavení at all.
 *
 * ## Rows, not cards
 *
 * `04 Navigace a hlášky` is explicit: a card is for a self-contained thing with its own actions, never
 * as a wrapper around a section. These are rows — the whole row is the link, so the target
 * is the size of the sentence describing it rather than the four words of its name.
 *
 * ## No second navigation
 *
 * There are no tabs above the content and no column of sections anywhere. Entry is from
 * here and the way out is the breadcrumb; `9a` counts what the alternative would cost —
 * panel, breadcrumb and tabs would be three navigations stacked over each other.
 */

/* No margin of its own: `9a` puts 20px between the subtitle and the first row, and the page
   head already spends 22px on exactly that. Adding both is how the list ends up floating. */
const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  maxWidth: '780px',
})

/*
 * Three columns: the name and its description, whatever the row reports, and the chevron.
 *
 * The padding and the negative margin are a pair. The fill a hover or a focus ring paints
 * has to reach past the text — a tint that stopped at the first letter would read as
 * highlighting the words rather than offering the row — so the row is padded outwards and
 * pulled back by the same 12px, which leaves the text aligned with the heading above it.
 */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--color-divider)',
  borderRadius: 'var(--radius-md)',
  color: 'inherit',
  display: 'grid',
  gap: '18px',
  gridTemplateColumns: '1fr auto 12px',
  marginInline: '-12px',
  padding: '15px 12px',
  textDecoration: 'none',

  /* The row *is* the choice here, so the tint is a run-up to the colour that opening it
     fills — the same reading `recurrence-start-page.tsx` gives its picker. */
  '&:hover': {
    background: 'var(--color-hover-quiet)',
  },

  ...focusRing,
})

const textStyle = css({ minWidth: 0 })

/*
 * The same step as the subtitle above the list, which is what `9a` draws: it puts the
 * subtitle at 13px and this at 13.5, and half a pixel apart is not two rungs of a 1.125
 * ladder — it is one rung told apart by weight and colour. The screen documents are drawn
 * in literal px and only `Tokeny` is written in the scale, so a number off the ladder is a
 * hand-drawn stand-in for a step rather than a step of its own.
 */
const nameStyle = css({
  color: 'var(--color-text)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
})

const descriptionStyle = css({
  color: 'var(--color-ink-soft)',
  display: 'block',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/**
 * What a row reports, when it is a quantity rather than a state.
 *
 * Quiet text, not a pill. `9a` spends a tag on two of the six rows and leaves the rest as
 * ordinary muted words, which is the whole distinction: a pill says *this is a state, and
 * somebody may have to do something about it*. Six pills would say that about the payment
 * term, and then say nothing when the backup stopped.
 */
const metaStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  whiteSpace: 'nowrap',
})

const chevronStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
})

const tagStyle = css({
  border: '1px solid transparent',
  borderRadius: 'var(--radius-pill)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  letterSpacing: 'var(--tracking-normal)',
  lineHeight: 'var(--line-height-2xs)',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

const okTagStyle = css({
  background: 'var(--color-ok-fill)',
  borderColor: 'var(--color-ok-line)',
  color: 'var(--color-ok-ink)',
})

/* The alarming half of the backup tag. `9a` draws only the healthy one here and puts the
   red on the section itself — but a row that reported nothing when the backup stopped would
   defeat the reason the backup is in Nastavení, so the tag keeps its place and changes
   colour. */
const alarmTagStyle = css({
  background: 'var(--color-danger-fill)',
  borderColor: 'var(--color-danger-line)',
  color: 'var(--color-danger-ink)',
})

function Row(
  handle: Handle<{
    description: string
    href: string
    /** A quantity, in quiet text rather than a pill. */
    meta?: string
    name: string
    /** Whether that quantity has figures in it, which is what `num` lines up. */
    numeric?: boolean
    /** A state, in a pill. Green when it is fine, red when somebody has to look. */
    tag?: { alarming: boolean; text: string }
  }>,
) {
  return () => {
    let { description, href, meta, name, numeric, tag } = handle.props

    return (
      <a href={href} mix={rowStyle}>
        <span mix={textStyle}>
          <span mix={nameStyle}>{name}</span>
          <span mix={descriptionStyle}>{description}</span>
        </span>
        <span>
          {tag === undefined ? null : (
            <span mix={[tagStyle, tag.alarming ? alarmTagStyle : okTagStyle]}>{tag.text}</span>
          )}
          {meta === undefined ? null : (
            <span class={numeric === true ? 'num' : undefined} mix={metaStyle}>
              {meta}
            </span>
          )}
        </span>
        <span aria-hidden="true" mix={chevronStyle}>
          ›
        </span>
      </a>
    )
  }
}

export type HubPageProps = {
  /** Whichever appearance is stored, in the words the switch on the account uses. */
  appearance: string
  backup: BackupStatus
  dueDays: number
  editor?: LayoutEditor
  /**
   * Whether the association has nobody appointed to sign **and** a rule that issues.
   *
   * Both halves, because the state only means something when it has a consequence: before
   * the first standing order nobody is deprived of anything, and a warning that is on from
   * the first day is one people learn to look past before it starts saying something.
   */
  nobodySigns: boolean
  orgName: string
  unitCount: number
}

export function HubPage(handle: Handle<HubPageProps>) {
  return () => {
    let { appearance, backup, dueDays, editor, nobodySigns, orgName, unitCount } = handle.props

    return (
      <Layout
        /* No breadcrumbs: `10a` says a screen that is itself a panel item has a path one
           step long, and a path of one step is not a path. */
        editor={editor}
        heading="Nastavení"
        orgName={orgName}
        section="settings"
        subtitle="Šest oblastí. Každá je vlastní obrazovka s vlastní adresou."
        title="Nastavení"
      >
        <div mix={listStyle}>
          {/*
            One tag in the slot, and this one wins whatever else wants it: `9a` decides
            precedence by whether the consequence has already left the app. A draft carrying
            an old address is repaired before it is issued; an invoice printed with no
            signature strip has gone out on paper.
          */}
          <Row
            description="Název, adresa a IČO do každé nové faktury — a kdo za spolek podepisuje"
            href={routes.settings.organization.href()}
            name="Údaje spolku"
            tag={nobodySigns ? { alarming: true, text: 'Za spolek nikdo nepodepisuje' } : undefined}
          />
          <Row
            description="Bankovní účet, IBAN a QR platba"
            href={routes.settings.invoicing.href()}
            meta={`splatnost ${days(dueDays)}`}
            name="Fakturace"
            numeric
          />
          <Row
            description="Text e‑mailu s fakturou a text upomínky"
            href={routes.settings.email.href()}
            name="E‑maily"
          />
          <Row
            description="Měrné jednotky, které nabízí vystavení"
            href={routes.settings.codeLists.href()}
            meta={units(unitCount)}
            name="Číselníky"
            numeric
          />
          <Row
            description="Noční záloha databáze"
            href={routes.settings.backup.href()}
            name="Sdílení a záloha"
            tag={{ alarming: backupIsAlarming(backup), text: backupTag(backup) }}
          />
          {/*
            `9a` writes the description as *Jazyk, vzhled aplikace a přihlášení*. The first
            word is the signature here instead: a rozcestník says what is behind the link, and
            the language switch is drawn but not built while the signature is on the screen.
          */}
          <Row
            description="Podpis, vzhled aplikace a přihlášení"
            href={routes.settings.account.href()}
            meta={appearance}
            name="Váš účet"
          />
        </div>
      </Layout>
    )
  }
}

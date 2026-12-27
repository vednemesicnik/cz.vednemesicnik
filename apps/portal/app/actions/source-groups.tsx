import type { Handle } from 'remix/component'
import { Dashcard } from '@vednemesicnik/ui/public/dashcard/component.tsx'
import { DashcardAge } from '@vednemesicnik/ui/public/dashcard-age/component.tsx'
import { DashcardBar } from '@vednemesicnik/ui/public/dashcard-bar/component.tsx'
import { DashcardCount } from '@vednemesicnik/ui/public/dashcard-count/component.tsx'
import { DashcardLabel } from '@vednemesicnik/ui/public/dashcard-label/component.tsx'
import { DashcardMeta } from '@vednemesicnik/ui/public/dashcard-meta/component.tsx'
import { DashcardSource } from '@vednemesicnik/ui/public/dashcard-source/component.tsx'
import { DashcardUnit } from '@vednemesicnik/ui/public/dashcard-unit/component.tsx'
import { Dashcards } from '@vednemesicnik/ui/public/dashcards/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'

import type { CardGroup } from '../sources/catalogue.ts'
import {
  answerAge,
  cardFigure,
  NOTHING_WAITS,
  PROGRESS_GROUP,
  UNAVAILABLE,
  WAITING_GROUP,
  waitingMeta,
} from '../sources/source-words.ts'
import type { ShownCard } from '../sources/waiting.server.ts'

export type SourceGroupsProps = {
  /** Now, which the cards' days and ages are said from. */
  at: Temporal.Instant
  cards: readonly ShownCard[]
}

const GROUPS: readonly { group: CardGroup; title: string }[] = [
  { group: 'waiting', title: WAITING_GROUP },
  { group: 'progress', title: PROGRESS_GROUP },
]

function groupOf({ card, source }: ShownCard): CardGroup | null {
  return Object.hasOwn(source.kinds, card.kind) ? source.kinds[card.kind].group : null
}

/** One source card (`11b`): the whole card one link to where the work is done. */
function SourceDashcard(handle: Handle<{ at: Temporal.Instant; shown: ShownCard }>) {
  return () => {
    let { at, shown } = handle.props
    let { card, isUnavailable, source, takenAt } = shown
    let kind = source.kinds[card.kind]
    let isProgress = kind.group === 'progress'
    let isZero = !isProgress && card.count === 0
    let foot = kind.foot === undefined ? null : { isLate: false, text: kind.foot }
    let meta = isUnavailable
      ? { isLate: false, text: UNAVAILABLE }
      : isZero
        ? { isLate: false, text: NOTHING_WAITS }
        : isProgress
          ? foot
          : (waitingMeta(card, at, kind.due) ?? foot)
    return (
      <Dashcard
        href={card.href}
        /* Wide for the bar: a count of the shared work with no total has none (`11a`). */
        isWide={isProgress && card.total !== null}
        state={isUnavailable ? 'unavailable' : isZero ? 'zero' : undefined}
      >
        <DashcardSource>{kind.label ?? source.label}</DashcardSource>
        {isUnavailable ? (
          <DashcardCount isMissing />
        ) : (
          <DashcardCount>
            {cardFigure(card.count, card.total)}
            {kind.unit === undefined ? null : <DashcardUnit>{kind.unit}</DashcardUnit>}
          </DashcardCount>
        )}
        <DashcardLabel>{kind.title}</DashcardLabel>
        {isProgress && !isUnavailable && card.total !== null && card.total > 0 ? (
          <DashcardBar share={card.count / card.total} />
        ) : null}
        {meta === null ? null : <DashcardMeta isLate={meta.isLate}>{meta.text}</DashcardMeta>}
        {takenAt === null || isUnavailable ? null : (
          <DashcardAge>{answerAge(takenAt, at)}</DashcardAge>
        )}
      </Dashcard>
    )
  }
}

/**
 * The sources' cards above the group sections, in two groups of cards: what waits for the person, and how
 * the shared work goes (product decision 9). A group without cards is not drawn at all (`11e`).
 */
export function SourceGroups(handle: Handle<SourceGroupsProps>) {
  return () => {
    let { at, cards } = handle.props
    return GROUPS.map(({ group, title }) => {
      let own = cards.filter((shown) => groupOf(shown) === group)
      if (own.length === 0) return null
      return (
        <DetailSection>
          <DetailSectionTitle>{title}</DetailSectionTitle>
          <Dashcards>
            {own.map((shown) => (
              <SourceDashcard at={at} shown={shown} />
            ))}
          </Dashcards>
        </DetailSection>
      )
    })
  }
}

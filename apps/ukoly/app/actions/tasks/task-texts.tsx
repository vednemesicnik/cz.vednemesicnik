import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { BlockFoot } from '@vednemesicnik/ui/public/block-foot/component.tsx'
import { DetailMain } from '@vednemesicnik/ui/public/detail-main/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Task } from '../../data/tasks.server.ts'
import { descriptionParts } from '../../domain/description-parts.ts'
import { TaskHistory } from './task-history.tsx'

/* `.desc` of `navrh.css`: the text as it was typed, its lines included. */
const descriptionStyle = css({
  color: 'var(--text-primary)',
  fontSize: '15px',
  lineHeight: 1.6,
  margin: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
  whiteSpace: 'pre-line',
})

/* `.result`: what a person wrote when the task ended, apart from what was asked for. */
const endStyle = css({
  background: 'var(--bg-secondary)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontSize: '15px',
  lineHeight: 1.6,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '12px 16px',
  textWrap: 'pretty',
  whiteSpace: 'pre-line',
})

/* `.links`. */
const linksStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '8px',
  listStyle: 'none',
  margin: 0,
  overflowWrap: 'anywhere',
  padding: 0,
})

const hostStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: '12px',
  marginInlineStart: '6px',
})

/** A link out of Úkoly, which leads where somebody wrote. */
function OutLink(handle: Handle<{ children: string; href: string }>) {
  return () => (
    <Link href={handle.props.href} rel="noopener noreferrer" target="_blank">
      {handle.props.children}
      <NewTabMark />
    </Link>
  )
}

/** What the end of a task left, its result or the reason it was cancelled, or `null`. */
function endOf({ cancelReason, result }: Task): { text: string; title: string } | null {
  if (result !== null) return { text: result, title: 'Výsledek' }
  return cancelReason === null ? null : { text: cancelReason, title: 'Důvod zrušení' }
}

/**
 * The texts of a task (`13a`): how it ended first, since that is what people look a finished one up
 * for (`13c`), then its description, its links and its history. A text nobody wrote has no section.
 */
export function TaskTexts(handle: Handle<{ task: Task }>) {
  return () => {
    let { task } = handle.props
    let end = endOf(task)

    return (
      <DetailMain>
        {end === null ? null : (
          <DetailSection>
            <DetailSectionTitle>{end.title}</DetailSectionTitle>
            <p mix={endStyle}>{end.text}</p>
          </DetailSection>
        )}
        {task.description === null ? null : (
          <DetailSection>
            <DetailSectionTitle>Popis</DetailSectionTitle>
            <p mix={descriptionStyle}>
              {descriptionParts(task.description).map(({ isLink, text }) =>
                isLink ? <OutLink href={text}>{text}</OutLink> : text,
              )}
            </p>
          </DetailSection>
        )}
        {task.links.length === 0 ? null : (
          <DetailSection>
            <DetailSectionTitle>Odkazy</DetailSectionTitle>
            <ul mix={linksStyle}>
              {task.links.map(({ label, url }) => (
                <li>
                  <OutLink href={url}>{label ?? url}</OutLink>
                  {label === null ? null : <small mix={hostStyle}>{new URL(url).host}</small>}
                </li>
              ))}
            </ul>
          </DetailSection>
        )}
        <DetailSection>
          <DetailSectionTitle>Historie</DetailSectionTitle>
          <TaskHistory events={task.history} />
          <BlockFoot>{tied`Jednotlivé záznamy v historii nelze smazat.`}</BlockFoot>
        </DetailSection>
      </DetailMain>
    )
  }
}

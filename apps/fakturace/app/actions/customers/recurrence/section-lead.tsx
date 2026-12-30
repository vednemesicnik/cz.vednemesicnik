import { css, type Handle, type RemixNode } from 'remix/component'

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '4px' })

const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
})

/** The heading of a section with its sentence close under it. */
export function SectionHead(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={headStyle}>{handle.props.children}</div>
}

/** The quiet sentence of a section, under its heading or in place of what it would hold. */
export function SectionLead(handle: Handle<{ children?: RemixNode }>) {
  return () => <p mix={leadStyle}>{handle.props.children}</p>
}

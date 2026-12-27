/*
 * The design system's `.vdm-detail__col`, which `DetailMain` and `DetailAside` draw with: the
 * sections of a column one under another, a hairline between them. Its own width is what the rows
 * and the history inside it read.
 */
export const DETAIL_COLUMN_LOOK = {
  containerType: 'inline-size',
  display: 'flex',
  flexDirection: 'column',
  gap: '32px',
  minWidth: 0,

  '& > *': { minWidth: 0 },
  '& > * + *': { borderTop: '1px solid var(--border)', paddingTop: '24px' },
} as const

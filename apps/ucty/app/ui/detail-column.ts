/*
 * The column of a page of boxes, `.det` in `20-Sprava.dc.html`: Settings (`20f`) and one request
 * (`20c`). A plain style object, so a page adds its own rules to the same mix.
 */
export const DETAIL_COLUMN = {
  display: 'flex',
  flexDirection: 'column',
  gap: '24px',
  maxInlineSize: '860px',
  width: '100%',
} as const

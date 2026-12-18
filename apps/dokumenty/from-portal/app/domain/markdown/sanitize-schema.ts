import type { Schema } from 'hast-util-sanitize'

const ALIGNMENT: [string, ...string[]] = ['align', 'left', 'center', 'right']

/**
 * The portal's allow-list for a guide's HTML tree (`security.md` § What members write, step 3):
 * what it does not name is dropped, attributes included. No `id`, `class`, `style` or `on…`, no
 * `img`, `iframe`, `script`, `form` or `input`; an `href` only on `a`, only `https` or `mailto`.
 * The links that pass are checked once more after it, since it lets an address without a protocol
 * through.
 */
export const GUIDE_SCHEMA: Schema = {
  ancestors: {
    li: ['ol', 'ul'],
    tbody: ['table'],
    td: ['table'],
    th: ['table'],
    thead: ['table'],
    tr: ['table'],
  },
  attributes: {
    a: ['href'],
    ol: ['start'],
    td: [ALIGNMENT],
    th: [ALIGNMENT],
  },
  clobber: [],
  clobberPrefix: '',
  protocols: { href: ['https', 'mailto'] },
  required: {},
  strip: ['script', 'style'],
  tagNames: [
    'p',
    'h2',
    'h3',
    'h4',
    'strong',
    'em',
    'ul',
    'ol',
    'li',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'blockquote',
    'code',
    'pre',
    'hr',
    'br',
  ],
}

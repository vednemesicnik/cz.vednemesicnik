import { createPageSEO } from '~/utils/create-page-seo'
import { resolveOgImageUrl } from '~/utils/resolve-og-image-url'

import type { Route } from './+types/route'

// Linked from every article and from the editorial-board page, and the
// leaflet's QR code leads here; still kept out of search results (design 15e).
export const meta: Route.MetaFunction = ({ location }) =>
  createPageSEO({
    ogImage: resolveOgImageUrl(null, ENV.BASE_URL),
    robots: 'noindex, nofollow',
    title: 'Přihláška do redakce',
    url: new URL(location.pathname, ENV.BASE_URL).href,
  })

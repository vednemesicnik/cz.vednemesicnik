import { createController } from 'remix/router'

import { routes } from '../routes.ts'
import { PlaceholderPage } from './placeholder-page.tsx'

/** `/`: the placeholder that stands where the meetings' list will be. */
export default function createHomeController() {
  return createController(routes, {
    actions: {
      home(context) {
        return context.render(<PlaceholderPage />)
      },
    },
  })
}

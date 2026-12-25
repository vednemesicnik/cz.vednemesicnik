// noinspection JSUnusedGlobalSymbols

import { MEMBERSHIP_APPLICATION_URL } from '~/config/membership-application-config'
import { redirectPermanently } from '~/utils/redirect-permanently'
import type { Route } from './+types/route'

// People were sent this address, so it has to stay.
export const loader = ({ url }: Route.LoaderArgs) => {
  throw redirectPermanently(url, MEMBERSHIP_APPLICATION_URL)
}

// A form left open in a browser still posts here.
export const action = ({ url }: Route.ActionArgs) => {
  throw redirectPermanently(url, MEMBERSHIP_APPLICATION_URL)
}

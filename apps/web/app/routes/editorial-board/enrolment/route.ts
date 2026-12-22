// noinspection JSUnusedGlobalSymbols

import { EDITORIAL_BOARD_ENROLMENT_URL } from '~/config/editorial-board-enrolment-config'
import { redirectPermanently } from '~/utils/redirect-permanently'
import type { Route } from './+types/route'

// The QR code on the printed leaflet leads to this address, so it has to stay.
export const loader = ({ url }: Route.LoaderArgs) => {
  throw redirectPermanently(url, EDITORIAL_BOARD_ENROLMENT_URL)
}

import { getPositions } from './utils/get-positions.server'

export const loader = async () => ({ positions: await getPositions() })

/**
 * The values of the Soupiska redakce filter on the author list, in the menu's
 * order (design 28a): in the newsroom, out of it, and not on its roster at all.
 */
export const NEWSROOM_FILTERS = ['in', 'out', 'none'] as const

export type NewsroomFilter = (typeof NEWSROOM_FILTERS)[number]

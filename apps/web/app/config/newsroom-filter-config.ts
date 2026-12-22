/**
 * The values of the Redakce filter on the author list, in the menu's order
 * (design 28a): in the newsroom, outside it, and not on its roster at all.
 */
export const NEWSROOM_FILTERS = ['in', 'outside', 'unlisted'] as const

export type NewsroomFilter = (typeof NEWSROOM_FILTERS)[number]

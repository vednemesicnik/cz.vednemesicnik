/**
 * Where somebody stands towards the listed groups, whose members alone work with invoices and
 * customers (`security.md` § Who gets in):
 *
 * - `member` of at least one;
 * - `outside` all of them, by the word of every one, or because none is listed;
 * - `unverified` while no group says yes and some cannot be asked, or is not on the domain: nobody
 *   knows, so it opens nothing, and it is no reason to tell a person they are not in a group.
 */
export type Standing = 'member' | 'outside' | 'unverified'

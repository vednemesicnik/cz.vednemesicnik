// Added to the address only by a form's submission: React Router marks an index
// route's action with it.
const SUBMISSION_PARAMETER = 'index'

/**
 * The address a public page stands for, the key of its `PageTransition` (18d):
 * a new one makes a new page, the next page of a list included. A form sent
 * from the page lands on the same page, so the parameter only a submission
 * adds doesn't count, and the form stays mounted to show its result.
 *
 * @param pathname - The location's path.
 * @param search - The location's search, with or without the `?`.
 * @returns The path and the search without the submission's parameter.
 */
export const getPageTransitionKey = (pathname: string, search: string) => {
  const parameters = new URLSearchParams(search)

  parameters.delete(SUBMISSION_PARAMETER)

  const rest = parameters.toString()

  return rest === '' ? pathname : `${pathname}?${rest}`
}

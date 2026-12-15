import { routes } from '../routes.ts'

/** The event's description: the meeting's own, and the line that points back to its page. */
export function eventDescription(
  meeting: { description: string; key: string },
  origin: string,
): string {
  let link = new URL(routes.meetings.show.href({ key: meeting.key }), origin).href
  let back = `Stránka schůzky: ${link}`
  return meeting.description === '' ? back : `${meeting.description}\n\n${back}`
}
